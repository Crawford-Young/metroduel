// ported from instrumenttuner@7156e04
// src/hooks/useTempoPlayback.ts

import { useCallback, useEffect, useRef } from 'react'
// Divergence: AudioContext comes from react-native-audio-api, not the DOM global.
import { AudioContext } from 'react-native-audio-api'
import { scheduleClick } from '@/lib/audio/click'
import {
  acquireClickSession,
  releaseClickSession,
  whenClickSessionReady,
} from '@/lib/audio/session'

export interface TempoPlayback {
  /** Play `beats` clicks at `bpm`, first beat accented. */
  readonly play: (bpm: number, beats: number) => void
}

/** A new context, or null when the native side can't open one. */
function openContext(): AudioContext | null {
  try {
    return new AudioContext()
  } catch {
    return null
  }
}

export function useTempoPlayback(): TempoPlayback {
  const contextRef = useRef<AudioContext | null>(null)
  // Only unmounting disables play(): a layout effect may call it before the
  // effect below has run.
  const unmountedRef = useRef(false)

  // Divergence: a native context keeps its audio driver until close() and is
  // never garbage-collected, and closing it does not release the iOS session.
  // The session is process-global, so this instance only drops its claim on
  // it (lib/audio/session) once its context has closed; the last claim out
  // deactivates it, letting other apps' audio resume. A non-null ref is the
  // claim. close() can reject (already closed, or a native failure), but
  // nothing else will close this context, so the claim is dropped either way.
  useEffect(() => {
    unmountedRef.current = false
    return () => {
      unmountedRef.current = true
      const ctx = contextRef.current
      contextRef.current = null
      ctx
        ?.close()
        .catch(() => undefined)
        .then(releaseClickSession)
    }
  }, [])

  const play = useCallback((bpm: number, beats: number) => {
    // Divergence: a stale callback after unmount would open a context no
    // cleanup closes, pinning the session active. Do nothing instead.
    if (unmountedRef.current) return
    // Divergence: never reuse a closed context. Replacing one keeps the claim
    // this instance already holds. If none opens, drop the claim and stay
    // silent rather than crash the caller; the next play() tries again.
    if (!contextRef.current || contextRef.current.state === 'closed') {
      if (!contextRef.current) acquireClickSession()
      contextRef.current = openContext()
      if (!contextRef.current) {
        releaseClickSession()
        return
      }
    }
    const ctx = contextRef.current

    // Divergence: the previous screen may still be deactivating the session.
    // Scheduling a click starts the native driver just as resume() does, so
    // both wait; the beats then share one later start and keep their spacing.
    whenClickSessionReady(() => {
      // Unmounted while waiting.
      if (contextRef.current !== ctx) return
      // Divergence: native resume() rejects when the driver can't start (e.g.
      // during a phone call). Swallow it: the clicks are simply not heard.
      if (ctx.state === 'suspended') ctx.resume().catch(() => undefined)

      // Divergence: read the clock once, so a render-quantum boundary mid-loop
      // can't shift the later beats.
      const start = ctx.currentTime
      const interval = 60 / bpm
      for (let i = 0; i < beats; i++) {
        scheduleClick(ctx, start + i * interval, i === 0)
      }
    })
  }, [])

  return { play }
}
