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
const LEAVE_NOTE = "It won't be saved."

export interface MatchHudProps {
  readonly names: readonly [string, string]
  readonly players: readonly [DuelPlayer, DuelPlayer]
  readonly activePlayer: PlayerIndex | null
  readonly roundNumber: number
  /** Leaves an unfinished match; null once it is over and has its own Exit. */
  readonly onExit: (() => void) | null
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

interface PlayBarProps extends Pick<MatchHudProps, 'roundNumber'> {
  readonly onExit: () => void
}

/**
 * Exit and the round. Exit asks first: an abandoned match is gone for good,
 * and in hot-seat the phone changes hands by its edges every turn. The answer
 * stays in this row, so the pad below holds still at the default text size,
 * and Stay takes Exit's place, so a double tap leaves nothing. At large text
 * the three wrap onto lines of their own.
 */
function PlayBar({ roundNumber, onExit }: PlayBarProps): React.JSX.Element {
  const [asking, setAsking] = useState(false)
  useAnnouncement(asking ? `${LEAVE_QUESTION} ${LEAVE_NOTE}` : null)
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
          onPress={() => setAsking(!asking)}
        />
      </View>
      {asking ? (
        <View
          className={large ? 'w-full' : 'items-center'}
          accessibilityLiveRegion="polite"
        >
          <AppText variant="heading">{LEAVE_QUESTION}</AppText>
          <AppText variant="muted">{LEAVE_NOTE}</AppText>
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
      accessibilityValue={{
        min: 0,
        max: STARTING_HP,
        now: player.hp,
        // Without a text iOS reads the value as a percentage.
        text: `${player.hp} of ${STARTING_HP} HP`,
      }}
      accessibilityState={{ selected: active }}
      className={`${large ? 'w-full' : 'flex-1'} gap-1.5 rounded-xl border-2 px-3 py-2 ${ring}`}
    >
      {active ? <BorderTag label="Turn" /> : null}
      <View className="flex-row items-baseline justify-between gap-2">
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
}: MatchHudProps): React.JSX.Element {
  const large = useLargeText()
  return (
    <View className="w-full gap-3 px-4 pt-2">
      {/* As tall as its buttons even without them, so the cards stay put. */}
      <View
        className={`min-h-[44px] w-full flex-row items-center gap-2 ${
          large ? 'flex-wrap' : 'justify-center'
        }`}
      >
        {onExit ? (
          <PlayBar roundNumber={roundNumber} onExit={onExit} />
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
