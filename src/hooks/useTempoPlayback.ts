// ported from instrumenttuner@7156e04
// src/hooks/useTempoPlayback.ts

import { useCallback, useEffect, useRef } from 'react'
// Divergence: AudioContext comes from react-native-audio-api, not the DOM global.
import { AudioContext } from 'react-native-audio-api'
import { useClickVoice } from '@/hooks/useClickVoice'
import {
  acquireClickSession,
  releaseClickSession,
  whenClickSessionReady,
} from '@/lib/audio/session'
import { CLICK_VOICES } from '@/lib/audio/voices'

export interface TempoPlayback {
  /**
   * Play `beats` clicks at `bpm`, first beat accented. Resolves once they are
   * scheduled: true, or false when no sound could start. Never rejects.
   */
  readonly play: (bpm: number, beats: number) => Promise<boolean>
}

/** A new context, or null when the native side can't open one. */
function openContext(): AudioContext | null {
  try {
    return new AudioContext()
  } catch {
    return null
  }
}

/**
 * Close a context, then drop its claim on the session. close() can reject
 * (already closed, or a native failure), but nothing else will close this
 * context, so the claim is dropped either way.
 */
function closeContext(ctx: AudioContext): void {
  void ctx
    .close()
    .catch(() => undefined)
    .then(releaseClickSession)
}

export function useTempoPlayback(): TempoPlayback {
  const contextRef = useRef<AudioContext | null>(null)
  /** When the last click scheduled on that context ends, on its clock. */
  const clicksEndRef = useRef(0)
  // Only unmounting disables play(): a layout effect may call it before the
  // effect below has run.
  const unmountedRef = useRef(false)

  // Divergence: a native context keeps its audio driver until close() and is
  // never garbage-collected, and closing it does not release the iOS session.
  // The session is process-global, so each open context holds one claim on it
  // (lib/audio/session), dropped once that context has closed; the last claim
  // out deactivates it, letting other apps' audio resume.
  useEffect(() => {
    unmountedRef.current = false
    return () => {
      unmountedRef.current = true
      const ctx = contextRef.current
      contextRef.current = null
      if (ctx) closeContext(ctx)
    }
  }, [])

  const play = useCallback(
    async (bpm: number, beats: number): Promise<boolean> => {
      // Divergence: a stale callback after unmount would open a context no
      // cleanup closes, pinning the session active. Do nothing instead.
      if (unmountedRef.current) return false
      // Divergence: a context's clock stops with the engine, so one still short
      // of its last click was cut off, and resuming it would sound the rest
      // over these beats. Closing it drops them; its state can't be trusted.
      const last = contextRef.current
      if (
        last &&
        last.state !== 'closed' &&
        last.currentTime < clicksEndRef.current
      ) {
        contextRef.current = null
        closeContext(last)
      }
      // Divergence: never reuse a closed context. Replacing one keeps the claim
      // it already holds. If none opens, drop the claim and stay silent rather
      // than crash the caller; the next play() tries again.
      if (!contextRef.current || contextRef.current.state === 'closed') {
        if (!contextRef.current) acquireClickSession()
        clicksEndRef.current = 0
        contextRef.current = openContext()
        if (!contextRef.current) {
          releaseClickSession()
          return false
        }
      }
      const ctx = contextRef.current

      // Divergence: the previous screen may still be deactivating the session.
      // Scheduling a click starts the native driver just as resume() does, so
      // both wait; the beats then share one later start and keep their spacing.
      await new Promise<void>(whenClickSessionReady)
      // Unmounted while waiting.
      if (contextRef.current !== ctx) return false
      // Divergence: resume whatever ctx.state says, because after an iOS
      // interruption it can still read 'running' over a paused engine. Native
      // resume() rejects when the driver can't start (e.g. during a phone call).
      // Schedule only after it, or the unheard clicks would sound on a later one.
      try {
        await ctx.resume()
      } catch {
        return false
      }
      if (contextRef.current !== ctx) return false

      // Divergence: read the clock once, so a render-quantum boundary mid-loop
      // can't shift the later beats.
      const start = ctx.currentTime
      const interval = 60 / bpm
      // Divergence: the click-choice build can swap the sound (today's otherwise).
      const voice = CLICK_VOICES[useClickVoice.getState().voice]
      for (let i = 0; i < beats; i++) {
        voice.schedule(ctx, start + i * interval, i === 0)
      }
      clicksEndRef.current = start + (beats - 1) * interval + voice.durationSec
      return true
    },
    [],
  )

  return { play }
}
