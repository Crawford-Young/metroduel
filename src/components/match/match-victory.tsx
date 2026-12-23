import { Text, View } from 'react-native'

import { MatchStage } from '@/components/match/match-stage'
import {
  DamageLine,
  RoundAnswers,
  roundSpoken,
  winLine,
  type RoundSummaryProps,
} from '@/components/match/round-summary'
import { Button } from '@/components/ui/button'
import { AppText } from '@/components/ui/text'
import { useAnnouncement } from '@/hooks/useAnnouncement'
import { useArmed } from '@/hooks/useArmed'
import { useLargeText } from '@/hooks/useLargeText'
import type { PlayerIndex } from '@/lib/duel/types'
import { REVIVE_HP } from '@/lib/match/loop'

const NO_REWARD_NOTE = 'No reward this time — try again, or play on.'

// The headline's 31.5 pt stops growing where "Maestro" still fits a small phone.
const HEADLINE_MAX_SCALE = 2

/**
 * What the victory screen is waiting on: nothing, leaving (no ad due), the
 * post-match ad, or the Second Wind's ad. An ad may be loading or showing.
 */
export type VictoryPending = 'none' | 'leaving' | 'ad' | 'second-wind'

/** Why the buttons are off, for the waits long enough to need a reason. */
const PENDING_STATUS: Readonly<Record<VictoryPending, string | null>> = {
  none: null,
  leaving: null,
  ad: 'An ad plays first, then you move on.',
  'second-wind': 'Preparing Second Wind',
}

export interface SecondWindOffer {
  readonly onAccept: () => void
  /** The last rewarded ad ended without earning the reward. */
  readonly noReward: boolean
}

export interface MatchVictoryProps extends RoundSummaryProps {
  readonly winner: PlayerIndex
  readonly rounds: number
  /** Anything but 'none' disables every button; the ads also say so. */
  readonly pending: VictoryPending
  /** Shown only in solo play, after player 1 falls, if an ad could play then. */
  readonly secondWind: SecondWindOffer | null
  readonly onRematch: () => void
  readonly onExit: () => void
}

/** Match over: the winner, any Second Wind, the final round, then what next. */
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
  const status = PENDING_STATUS[pending]
  const dimmed = status !== null
  const noReward = secondWind?.noReward ?? false
  const headline = winLine(names[winner])

  useAnnouncement(`Match over. ${headline}. ${roundSpoken({ names, result })}`)
  useAnnouncement(status)
  useAnnouncement(noReward ? NO_REWARD_NOTE : null)

  // The offer belongs with its button. That is pinned in view at the usual text
  // sizes, so the offer comes first; at large text it scrolls after the body.
  const large = useLargeText()
  const finalRound = (
    <View className="w-full items-center gap-4">
      <AppText variant="label" className="text-center">
        {`Final round · Target ${result.target} BPM`}
      </AppText>
      <RoundAnswers names={names} result={result} />
      <DamageLine names={names} result={result} />
    </View>
  )

  return (
    <MatchStage
      actions={
        <>
          {status ? (
            <AppText
              variant="muted"
              accessibilityLiveRegion="polite"
              className="text-center"
            >
              {status}
            </AppText>
          ) : null}
          {secondWind ? (
            <Button
              label="Second Wind"
              variant="outline"
              accessibilityHint={`Plays an ad, then you come back with ${REVIVE_HP} HP`}
              disabled={disabled}
              dimmed={dimmed}
              onPress={secondWind.onAccept}
            />
          ) : null}
          <View className="max-w-full flex-row flex-wrap justify-center gap-3">
            <Button
              label="Rematch"
              className="min-w-32 max-w-full grow px-6 py-4"
              disabled={disabled}
              dimmed={dimmed}
              onPress={onRematch}
            />
            <Button
              label="Exit"
              variant="outline"
              className="min-w-32 max-w-full grow px-6 py-4"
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
          <Text
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            maxFontSizeMultiplier={HEADLINE_MAX_SCALE}
            className={`text-center text-4xl font-bold tracking-tight ${
              winner === 0
                ? 'text-accent dark:text-accent-dark'
                : 'text-foreground dark:text-foreground-dark'
            }`}
          >
            {headline}
          </Text>
          <AppText variant="muted" className="text-center">
            {`${rounds} ${rounds === 1 ? 'round' : 'rounds'} played`}
          </AppText>
        </View>

        {large ? finalRound : null}
        {secondWind ? (
          <View className="w-full items-center gap-2 rounded-xl border border-accent px-4 py-3 dark:border-accent-dark">
            <AppText variant="heading" className="text-center">
              Second Wind
            </AppText>
            <AppText variant="body" className="text-center">
              {`Watch an ad to come back with ${REVIVE_HP} HP.`}
            </AppText>
            {noReward ? (
              <AppText
                variant="muted"
                accessibilityLiveRegion="polite"
                className="text-center"
              >
                {NO_REWARD_NOTE}
              </AppText>
            ) : null}
          </View>
        ) : null}
        {large ? null : finalRound}
      </View>
    </MatchStage>
  )
}
