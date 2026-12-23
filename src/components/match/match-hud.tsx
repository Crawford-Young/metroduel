import { useState } from 'react'
import { View } from 'react-native'

import { BorderTag } from '@/components/match/border-tag'
import { HealthBar } from '@/components/match/health-bar'
import { MultiplierBadge } from '@/components/match/multiplier-badge'
import { YOU } from '@/components/match/round-summary'
import { Button } from '@/components/ui/button'
import { AppText, TABULAR_NUMS } from '@/components/ui/text'
import { useAnnouncement } from '@/hooks/useAnnouncement'
import { useLargeText } from '@/hooks/useLargeText'
import {
  STARTING_HP,
  type DuelPlayer,
  type PlayerIndex,
} from '@/lib/duel/types'

const LEAVE_QUESTION = 'Leave match?'
const NOT_SAVED_NOTE = "It won't be saved."
const LOSS_NOTE = 'It counts as a loss.'

export interface LeaveQuestion {
  readonly asking: boolean
  /** What leaving now does to the match. */
  readonly note: string
  readonly toggle: () => void
}

export interface UseLeaveQuestionOptions {
  /** The match has ended; an open question is forgotten. */
  readonly over: boolean
  /** Leaving records a defeat (useMatchLoop's defeatStands). */
  readonly defeatStands: boolean
}

/**
 * The question Exit asks. Call it above the match's stages: at large text the
 * HUD remounts with each one, which would drop the question or repeat its
 * announcement.
 */
export function useLeaveQuestion({
  over,
  defeatStands,
}: UseLeaveQuestionOptions): LeaveQuestion {
  const [asking, setAsking] = useState(false)
  // So neither a rematch nor a revive opens with it.
  if (over && asking) setAsking(false)
  const note = defeatStands ? LOSS_NOTE : NOT_SAVED_NOTE
  useAnnouncement(asking ? `${LEAVE_QUESTION} ${note}` : null)
  return { asking, note, toggle: () => setAsking(!asking) }
}

export interface MatchHudProps {
  readonly names: readonly [string, string]
  readonly players: readonly [DuelPlayer, DuelPlayer]
  readonly activePlayer: PlayerIndex | null
  readonly roundNumber: number
  /** Leaves an unfinished match; null once it is over and has its own Exit. */
  readonly onExit: (() => void) | null
  readonly question: LeaveQuestion
}

function RoundPill({
  roundNumber,
}: Pick<MatchHudProps, 'roundNumber'>): React.JSX.Element {
  // At large text the cards are stacked, so "VS" sits between nothing.
  const versus = useLargeText() ? '' : ' · VS'
  return (
    <View className="max-w-full rounded-full bg-muted px-3 py-1 dark:bg-muted-dark">
      <AppText
        variant="label"
        style={TABULAR_NUMS}
        accessibilityLabel={`Round ${roundNumber}`}
      >
        {`Round ${roundNumber}${versus}`}
      </AppText>
    </View>
  )
}

interface PlayBarProps extends Pick<MatchHudProps, 'roundNumber' | 'question'> {
  readonly onExit: () => void
}

/**
 * Exit and the round. Exit asks first: an abandoned match can't be resumed,
 * and in hot-seat the phone changes hands by its edges every turn. The answer
 * stays in this row, so the pad below holds still at the default text size,
 * and Stay takes Exit's place, so a double tap leaves nothing. At large text
 * the three wrap onto lines of their own.
 */
function PlayBar({
  roundNumber,
  question: { asking, note, toggle },
  onExit,
}: PlayBarProps): React.JSX.Element {
  const large = useLargeText()
  // Equal sides keep the middle centred; large text needs all the width.
  const side = large ? '' : 'flex-1'

  return (
    <>
      <View className={`${side} items-start`}>
        <Button
          label={asking ? 'Stay' : 'Exit'}
          variant="outline"
          className="px-3 py-2"
          onPress={toggle}
        />
      </View>
      {asking ? (
        <View
          className={large ? 'w-full' : 'items-center'}
          accessibilityLiveRegion="polite"
        >
          <AppText variant="heading">{LEAVE_QUESTION}</AppText>
          <AppText variant="muted">{note}</AppText>
        </View>
      ) : (
        <RoundPill roundNumber={roundNumber} />
      )}
      <View className={`${side} items-end`}>
        {asking ? (
          <Button
            label="Leave"
            variant="danger"
            className="px-3 py-2"
            onPress={onExit}
          />
        ) : null}
      </View>
    </>
  )
}

interface PlayerCardProps {
  readonly index: PlayerIndex
  readonly name: string
  readonly player: DuelPlayer
  readonly active: boolean
}

function PlayerCard({
  index,
  name,
  player,
  active,
}: PlayerCardProps): React.JSX.Element {
  const ring = active
    ? 'border-accent dark:border-accent-dark'
    : 'border-border dark:border-border-dark'
  // One accessible element per player, so a screen reader hears whose turn
  // it is along with the health (as a progressbar) and the multiplier.
  const [whose, turn] =
    name === YOU ? ['Your', 'your turn'] : [name, 'their turn']
  const label = `${whose} health, multiplier times ${player.multiplier}${
    active ? `, ${turn}` : ''
  }`
  const large = useLargeText()
  return (
    <View
      testID={`hud-player-${index}`}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      // Not accessibilityValue, which React Native Web ignores.
      aria-valuemin={0}
      aria-valuemax={STARTING_HP}
      aria-valuenow={player.hp}
      // Without a text iOS reads the value as a percentage.
      aria-valuetext={`${player.hp} of ${STARTING_HP} HP`}
      accessibilityState={{ selected: active }}
      className={`${large ? 'w-full' : 'flex-1'} gap-1.5 rounded-xl border-2 px-3 py-2 ${ring}`}
    >
      {active ? <BorderTag label="Turn" /> : null}
      <View className="flex-row flex-wrap items-baseline justify-between gap-2">
        <AppText variant="heading" className="shrink">
          {name}
        </AppText>
        <MultiplierBadge multiplier={player.multiplier} />
      </View>
      <HealthBar hp={player.hp} maxHp={STARTING_HP} />
    </View>
  )
}

/**
 * The round, the way out, and both players' health and multipliers; the
 * player whose turn it is is ringed.
 */
export function MatchHud({
  names,
  players,
  activePlayer,
  roundNumber,
  onExit,
  question,
}: MatchHudProps): React.JSX.Element {
  const large = useLargeText()
  return (
    <View className="w-full gap-3 px-4 pt-2">
      {/* As tall as its buttons even without them, so the cards stay put. */}
      <View
        testID="hud-top-row"
        className={`min-h-[44px] w-full flex-row items-center gap-2 ${
          large ? 'flex-wrap' : 'justify-center'
        }`}
      >
        {onExit ? (
          <PlayBar
            roundNumber={roundNumber}
            question={question}
            onExit={onExit}
          />
        ) : (
          <RoundPill roundNumber={roundNumber} />
        )}
      </View>
      <View className={`w-full gap-3 ${large ? '' : 'flex-row'}`}>
        {([0, 1] as const).map((index) => (
          <PlayerCard
            key={index}
            index={index}
            name={names[index]}
            player={players[index]}
            active={activePlayer === index}
          />
        ))}
      </View>
    </View>
  )
}
