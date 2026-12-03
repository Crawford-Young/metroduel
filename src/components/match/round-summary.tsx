import { Text, View } from 'react-native'

import type { RoundResult } from '@/lib/duel/types'

const MONO_LINE =
  'font-mono text-sm tabular-nums text-foreground dark:text-foreground-dark'
const MONO_MUTED =
  'font-mono text-sm tabular-nums text-muted-foreground dark:text-muted-foreground-dark'

export interface RoundSummaryProps {
  readonly names: readonly [string, string]
  readonly result: RoundResult
}

/** Each player's answer and how far off it was, one line each. */
export function RoundAnswers({
  names,
  result,
}: RoundSummaryProps): React.JSX.Element {
  return (
    <View className="items-center gap-1">
      <Text className={MONO_LINE}>
        {`${names[0]} ${result.p1Answer} · off ${result.p1Distance}`}
      </Text>
      <Text className={MONO_LINE}>
        {`${names[1]} ${result.p2Answer} · off ${result.p2Distance}`}
      </Text>
    </View>
  )
}

/** How the damage was worked out: the gap times the winner's multiplier. */
export function DamageLine({
  result,
}: Pick<RoundSummaryProps, 'result'>): React.JSX.Element {
  return (
    <Text className={MONO_MUTED}>
      {`${result.gap} gap × ${result.multiplier} = ${result.damage} damage`}
    </Text>
  )
}
