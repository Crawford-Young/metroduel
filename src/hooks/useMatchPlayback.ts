import { useMetaStore } from '@/hooks/useMetaStore'
import { withSoundGate } from '@/hooks/useSoundGatedPlayback'
import { useTempoPlayback } from '@/hooks/useTempoPlayback'

function useSoundSetting(): boolean {
  return useMetaStore((state) => state.settings.sound)
}

/** The match route's playback hook: the native click, silent while Sound is off. */
export const useMatchPlayback = withSoundGate(useTempoPlayback, useSoundSetting)
