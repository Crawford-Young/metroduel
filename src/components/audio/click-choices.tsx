import { View } from 'react-native'

import { Choice } from '@/components/ui/choice'
import { useClickVoice } from '@/hooks/useClickVoice'
import type { TempoPlayback } from '@/hooks/useTempoPlayback'
import { CLICK_VOICE_IDS, CLICK_VOICES } from '@/lib/audio/voices'

const PREVIEW_BPM = 120
const PREVIEW_BEATS = 4

export interface ClickChoicesProps {
  readonly useTempoPlaybackImpl: () => TempoPlayback
}

/** One row to try the click voices by ear; only the click-choice build draws it. */
export function ClickChoices({
  useTempoPlaybackImpl,
}: ClickChoicesProps): React.JSX.Element {
  const voice = useClickVoice((state) => state.voice)
  const pick = useClickVoice((state) => state.pick)
  const { play } = useTempoPlaybackImpl()
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Click sound"
      className="w-full max-w-xl flex-row gap-1 self-center p-1"
    >
      {CLICK_VOICE_IDS.map((id) => (
        <Choice
          key={id}
          variant="pill"
          title={CLICK_VOICES[id].label}
          // Little padding: a short phone needs the height for the match, and 320 pt
          // the width for "Bright". Important, or the pill's own wins on web.
          className="!px-1 !py-0"
          selected={id === voice}
          onSelect={() => {
            pick(id)
            void play(PREVIEW_BPM, PREVIEW_BEATS)
          }}
        />
      ))}
    </View>
  )
}
