// ported from instrumenttuner@7156e04
// src/hooks/useTempoPlayback.ts

import { useCallback, useEffect, useRef } from 'react'
// Divergence: AudioContext comes from react-native-audio-api, not the DOM global.
import { AudioContext, AudioManager } from 'react-native-audio-api'
import { scheduleClick } from '@/lib/audio/click'
import { CLICK_AUDIO_SESSION } from '@/lib/audio/session'

export interface TempoPlayback {
  /** Play `beats` clicks at `bpm`, first beat accented. */
  readonly play: (bpm: number, beats: number) => void
}

export function useTempoPlayback(): TempoPlayback {
  const contextRef = useRef<AudioContext | null>(null)

  // Divergence: a native context keeps its audio driver until close() and is
  // never garbage-collected. Closing it does not release the iOS session, so
  // deactivate that too, letting other apps' audio resume.
  useEffect(
    () => () => {
      const ctx = contextRef.current
      contextRef.current = null
      ctx
        ?.close()
        .then(() => AudioManager.setAudioSessionActivity(false))
        .catch(() => undefined)
    },
    [],
  )

  const play = useCallback((bpm: number, beats: number) => {
    // Divergence: never reuse a closed context (also guards a ref that
    // outlived its cleanup).
    if (!contextRef.current || contextRef.current.state === 'closed') {
      AudioManager.setSystemOptions({ ios: CLICK_AUDIO_SESSION })
      contextRef.current = new AudioContext()
    }
    const ctx = contextRef.current
    // Divergence: native resume() rejects when the driver can't start (e.g.
    // during a phone call). Swallow it: the clicks are simply not heard.
    if (ctx.state === 'suspended') ctx.resume().catch(() => undefined)

    const interval = 60 / bpm
    for (let i = 0; i < beats; i++) {
      scheduleClick(ctx, ctx.currentTime + i * interval, i === 0)
    }
  }, [])

  return { play }
}
