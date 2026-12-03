import { Text, View } from 'react-native'

import {
  DamageLine,
  RoundAnswers,
  type RoundSummaryProps,
} from '@/components/match/round-summary'
import { Button } from '@/components/ui/button'
import { AppText } from '@/components/ui/text'
import { useArmed } from '@/hooks/useArmed'
import type { PlayerIndex } from '@/lib/duel/types'
import { REVIVE_HP } from '@/lib/match/loop'

export interface SecondWindOffer {
  readonly onAccept: () => void
  /** The last rewarded ad ended without earning the reward. */
  readonly noReward: boolean
}

export interface MatchVictoryProps extends RoundSummaryProps {
  readonly winner: PlayerIndex
  readonly rounds: number
  /** An ad is loading or playing: every button waits. */
  readonly busy: boolean
  /** Shown only in solo play, after player 1 falls, when an ad can play. */
  readonly secondWind: SecondWindOffer | null
  readonly onRematch: () => void
  readonly onExit: () => void
}

/** Match over: the winner, rounds played and the final round, then what next. */
export function MatchVictory({
  names,
  winner,
  rounds,
  result,
  busy,
  secondWind,
  onRematch,
  onExit,
}: MatchVictoryProps): React.JSX.Element {
  // These appear right after the last tap: an extra tap must not press them.
  const armed = useArmed()
  const whenArmed = (action: () => void): (() => void) | undefined =>
    armed ? action : undefined

  return (
    <View className="w-full max-w-sm items-center gap-6">
      <View className="items-center gap-2">
        <AppText variant="label">Match over</AppText>
        <Text className="text-center text-4xl font-bold tracking-tight text-accent dark:text-accent-dark">
          {`${names[winner]} wins`}
        </Text>
        <AppText variant="muted">
          {`${rounds} ${rounds === 1 ? 'round' : 'rounds'} played`}
        </AppText>
      </View>

      <View className="items-center gap-2">
        <AppText variant="label">{`Final round · Target ${result.target}`}</AppText>
        <RoundAnswers names={names} result={result} />
        <DamageLine result={result} />
      </View>

      {secondWind ? (
        <View className="w-full items-center gap-3 rounded-xl border border-accent px-4 py-4 dark:border-accent-dark">
          <AppText variant="body" className="text-center">
            {`Watch an ad to come back with ${REVIVE_HP} HP.`}
          </AppText>
          <Button
            label="Second Wind"
            accessibilityHint={`Plays an ad, then you come back with ${REVIVE_HP} HP`}
            disabled={busy}
            onPress={whenArmed(secondWind.onAccept)}
          />
          {secondWind.noReward ? (
            <AppText variant="muted" className="text-center">
              No reward this time — try again, or play on.
            </AppText>
          ) : null}
        </View>
      ) : null}

      <View className="flex-row gap-3">
        <Button
          label="Rematch"
          className="min-w-32 px-6 py-4"
          disabled={busy}
          onPress={whenArmed(onRematch)}
        />
        <Button
          label="Exit"
          variant="outline"
          className="min-w-32 px-6 py-4"
          disabled={busy}
          onPress={whenArmed(onExit)}
        />
      </View>
    </View>
  )
}
