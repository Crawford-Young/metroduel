import { View } from 'react-native'

import { PulsePips } from '@/components/match/beat-pips'
import { AppText } from '@/components/ui/text'
import { useAiTurn } from '@/hooks/useAiTurn'
import { useAnnouncement } from '@/hooks/useAnnouncement'
import type { AiTier } from '@/lib/duel/ai'
import { AI_TIER_LABELS } from '@/lib/duel/opponent'
import type { DuelMode } from '@/lib/duel/types'

export interface AiTurnProps {
  readonly tier: AiTier
  readonly mode: DuelMode
  readonly target: number
  readonly onSubmit: (answer: number) => void
  readonly rng?: () => number
}

/** The AI's turn in solo play: a short "thinking" beat, then its answer lands. */
export function AiTurn({
  tier,
  mode,
  target,
  onSubmit,
  rng,
}: AiTurnProps): React.JSX.Element {
  const thinking = `${AI_TIER_LABELS[tier]} AI is thinking…`
  useAiTurn({ tier, mode, target, onSubmit, rng })
  useAnnouncement(thinking)

  return (
    <View className="w-full max-w-sm items-center gap-6">
      <AppText variant="label" className="text-center">
        {"Opponent's turn"}
      </AppText>
      <PulsePips />
      <AppText
        variant="heading"
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        className="text-center"
      >
        {thinking}
      </AppText>
    </View>
  )
}
