// PLACEHOLDER — replaced by #24 (reveal / victory screens, HUD polish, Second
// Wind, stats recording). Just enough to keep the match loop playable.
import { View } from 'react-native'

import { Button } from '@/components/ui/button'
import { AppText } from '@/components/ui/text'
import type { RoundResult } from '@/lib/duel/types'

interface ResultSummaryProps {
  readonly names: readonly [string, string]
  readonly result: RoundResult
}

function ResultSummary({
  names,
  result,
}: ResultSummaryProps): React.JSX.Element {
  const loser = result.winner === 0 ? names[1] : names[0]
  return (
    <View className="items-center gap-1">
      <AppText variant="muted">
        {`Target ${result.target} · ${names[0]} ${result.p1Answer} · ${names[1]} ${result.p2Answer}`}
      </AppText>
      <AppText variant="muted">
        {result.winner === null ? 'No damage' : `${loser} −${result.damage} HP`}
      </AppText>
    </View>
  )
}

export interface RevealPlaceholderProps extends ResultSummaryProps {
  readonly onNext: () => void
}

/** Placeholder for #24's reveal screen. */
export function RevealPlaceholder({
  names,
  result,
  onNext,
}: RevealPlaceholderProps): React.JSX.Element {
  return (
    <View className="w-full max-w-sm items-center gap-6">
      <AppText variant="title">
        {result.winner === null
          ? 'Tie round'
          : `Round to ${names[result.winner]}`}
      </AppText>
      <ResultSummary names={names} result={result} />
      <Button label="Next round" onPress={onNext} />
    </View>
  )
}

export interface VictoryPlaceholderProps extends ResultSummaryProps {
  readonly onRematch: () => void
  readonly onExit: () => void
}

/** Placeholder for #24's victory screen. A defeat always has a winner. */
export function VictoryPlaceholder({
  names,
  result,
  onRematch,
  onExit,
}: VictoryPlaceholderProps): React.JSX.Element {
  return (
    <View className="w-full max-w-sm items-center gap-6">
      <AppText variant="title">{`Match to ${names[result.winner ?? 0]}`}</AppText>
      <ResultSummary names={names} result={result} />
      <View className="items-center gap-3">
        <Button label="Rematch" onPress={onRematch} />
        <Button label="Exit" variant="outline" onPress={onExit} />
      </View>
    </View>
  )
}
