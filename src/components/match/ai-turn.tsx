import { ActivityIndicator, View } from 'react-native'

import { AppText } from '@/components/ui/text'
import { useAiTurn } from '@/hooks/useAiTurn'
import { useAppColorScheme } from '@/hooks/useAppColorScheme'
import type { AiTier } from '@/lib/duel/ai'
import { AI_TIER_LABELS } from '@/lib/duel/opponent'
import type { DuelMode } from '@/lib/duel/types'
import colors from '@/theme/colors.json'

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
  useAiTurn({ tier, mode, target, onSubmit, rng })
  // ActivityIndicator takes a colour prop, not a class (web ignores the class).
  const spinner =
    useAppColorScheme() === 'light' ? colors.accent.DEFAULT : colors.accent.dark

  return (
    <View className="w-full max-w-sm items-center gap-6">
      <AppText variant="label">{"Opponent's turn"}</AppText>
      <ActivityIndicator size="large" color={spinner} />
      <AppText variant="heading" className="text-center">
        {`${AI_TIER_LABELS[tier]} AI is thinking…`}
      </AppText>
    </View>
  )
}
