// ported from instrumenttuner@7156e04
// src/hooks/useTempoPlayback.ts

import { useCallback, useEffect, useRef } from 'react'
// Divergence: AudioContext comes from react-native-audio-api, not the DOM global.
import { AudioContext } from 'react-native-audio-api'
import { scheduleClick } from '@/lib/audio/click'
import { acquireClickSession, releaseClickSession } from '@/lib/audio/session'

export interface TempoPlayback {
  /** Play `beats` clicks at `bpm`, first beat accented. */
  readonly play: (bpm: number, beats: number) => void
}

export function useTempoPlayback(): TempoPlayback {
  const contextRef = useRef<AudioContext | null>(null)
  const mountedRef = useRef(false)

  // Divergence: a native context keeps its audio driver until close() and is
  // never garbage-collected, and closing it does not release the iOS session.
  // The session is process-global, so this instance only drops its claim on
  // it (lib/audio/session) once its context has closed; the last claim out
  // deactivates it, letting other apps' audio resume. A non-null ref is the
  // claim. close() rejects only for a context that is already closed, so the
  // claim is dropped either way.
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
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
    if (!mountedRef.current) return
    // Divergence: never reuse a closed context. Replacing one keeps the claim
    // this instance already holds.
    if (!contextRef.current) {
      acquireClickSession()
      try {
        contextRef.current = new AudioContext()
      } catch (error) {
        releaseClickSession()
        throw error
      }
    } else if (contextRef.current.state === 'closed') {
      contextRef.current = new AudioContext()
    }
    const ctx = contextRef.current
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
  }, [])

  return { play }
}
