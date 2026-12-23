import { useCallback, useMemo } from 'react'

import type { TempoPlayback } from '@/hooks/useTempoPlayback'

/**
 * Wraps a playback hook so play() is silent while the sound setting is off.
 * Call it once at module level: the result is a hook and must keep one
 * identity across renders.
 */
export function withSoundGate(
  usePlayback: () => TempoPlayback,
  useSoundOn: () => boolean,
): () => TempoPlayback {
  return function useSoundGatedPlayback(): TempoPlayback {
    const { play: playAlways } = usePlayback()
    const soundOn = useSoundOn()
    const play = useCallback(
      (bpm: number, beats: number) =>
        soundOn ? playAlways(bpm, beats) : Promise.resolve(false),
      [playAlways, soundOn],
    )
    return useMemo(() => ({ play }), [play])
  }
}
