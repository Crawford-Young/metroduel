import { useEffect } from 'react'
import { AccessibilityInfo, Text, View } from 'react-native'

import { MatchStage } from '@/components/match/match-stage'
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

const NO_REWARD_NOTE = 'No reward this time — try again, or play on.'

/**
 * What the victory screen is waiting on: nothing, leaving (no ad due), or an
 * ad that is loading or showing.
 */
export type VictoryPending = 'none' | 'leaving' | 'ad'

export interface SecondWindOffer {
  readonly onAccept: () => void
  /** The last rewarded ad ended without earning the reward. */
  readonly noReward: boolean
}

export interface MatchVictoryProps extends RoundSummaryProps {
  readonly winner: PlayerIndex
  readonly rounds: number
  /** Anything but 'none' disables every button; 'ad' also says so. */
  readonly pending: VictoryPending
  /** Shown only in solo play, after player 1 falls, if an ad could play then. */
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
  pending,
  secondWind,
  onRematch,
  onExit,
}: MatchVictoryProps): React.JSX.Element {
  // The buttons sit in the action area, away from the pad; the arming delay
  // is a backstop for a stray tap right after the last beat.
  const armed = useArmed()
  const disabled = !armed || pending !== 'none'
  // Only a pending ad fades the buttons; the arming delay must not flash.
  const dimmed = pending === 'ad'
  const noReward = secondWind?.noReward ?? false

  useEffect(() => {
    if (noReward) AccessibilityInfo.announceForAccessibility(NO_REWARD_NOTE)
  }, [noReward])

  return (
    <MatchStage
      actions={
        <>
          {pending === 'ad' ? (
            <AppText variant="muted" accessibilityLiveRegion="polite">
              Loading ad…
            </AppText>
          ) : null}
          {secondWind ? (
            <Button
              label="Second Wind"
              accessibilityHint={`Plays an ad, then you come back with ${REVIVE_HP} HP`}
              disabled={disabled}
              dimmed={dimmed}
              onPress={secondWind.onAccept}
            />
          ) : null}
          <View className="flex-row gap-3">
            <Button
              label="Rematch"
              className="min-w-32 px-6 py-4"
              disabled={disabled}
              dimmed={dimmed}
              onPress={onRematch}
            />
            <Button
              label="Exit"
              variant="outline"
              className="min-w-32 px-6 py-4"
              disabled={disabled}
              dimmed={dimmed}
              onPress={onExit}
            />
          </View>
        </>
      }
    >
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
          <View className="w-full items-center gap-2 rounded-xl border border-accent px-4 py-3 dark:border-accent-dark">
            <AppText variant="heading">Second Wind</AppText>
            <AppText variant="body" className="text-center">
              {`Watch an ad to come back with ${REVIVE_HP} HP.`}
            </AppText>
            {noReward ? (
              <AppText variant="muted" className="text-center">
                {NO_REWARD_NOTE}
              </AppText>
            ) : null}
          </View>
        ) : null}
      </View>
    </MatchStage>
  )
}
