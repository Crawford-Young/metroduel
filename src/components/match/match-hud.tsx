import { View } from 'react-native'

import { HealthBar } from '@/components/match/health-bar'
import { MultiplierBadge } from '@/components/match/multiplier-badge'
import { AppText } from '@/components/ui/text'
import {
  STARTING_HP,
  type DuelPlayer,
  type PlayerIndex,
} from '@/lib/duel/types'

export interface MatchHudProps {
  readonly names: readonly [string, string]
  readonly players: readonly [DuelPlayer, DuelPlayer]
  readonly activePlayer: PlayerIndex | null
  readonly roundNumber: number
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
  const label = `${name} health, multiplier times ${player.multiplier}${
    active ? ', their turn' : ''
  }`
  return (
    <View
      testID={`hud-player-${index}`}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: STARTING_HP, now: player.hp }}
      accessibilityState={{ selected: active }}
      className={`flex-1 gap-1.5 rounded-xl border-2 px-3 py-2 ${ring}`}
    >
      <View className="flex-row items-baseline justify-between gap-2">
        <AppText variant="heading" numberOfLines={1} className="shrink">
          {name}
        </AppText>
        <MultiplierBadge multiplier={player.multiplier} />
      </View>
      <HealthBar hp={player.hp} maxHp={STARTING_HP} />
    </View>
  )
}

/** Both players' health and multipliers; the player whose turn it is is ringed. */
export function MatchHud({
  names,
  players,
  activePlayer,
  roundNumber,
}: MatchHudProps): React.JSX.Element {
  return (
    <View className="w-full gap-2 px-4 pt-2">
      <AppText variant="label" className="text-center">
        {`Round ${roundNumber}`}
      </AppText>
      <View className="w-full flex-row gap-3">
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
