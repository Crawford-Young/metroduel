import { View } from 'react-native'

import { AppText } from '@/components/ui/text'
import type { DuelPlayer, PlayerIndex } from '@/lib/duel/types'

export interface MatchHudProps {
  readonly names: readonly [string, string]
  readonly players: readonly [DuelPlayer, DuelPlayer]
  readonly activePlayer: PlayerIndex | null
  readonly roundNumber: number
}

interface PlayerCardProps {
  readonly name: string
  readonly player: DuelPlayer
  readonly active: boolean
  readonly alignEnd: boolean
}

function PlayerCard({
  name,
  player,
  active,
  alignEnd,
}: PlayerCardProps): React.JSX.Element {
  const ring = active
    ? 'border-accent dark:border-accent-dark'
    : 'border-border dark:border-border-dark'
  return (
    <View
      accessible
      accessibilityLabel={`${name}: ${player.hp} HP, multiplier ×${player.multiplier}`}
      className={`flex-1 gap-0.5 rounded-xl border-2 px-3 py-2 ${ring} ${
        alignEnd ? 'items-end' : ''
      }`}
    >
      <AppText variant="label" numberOfLines={1}>
        {name}
      </AppText>
      <View className="flex-row items-baseline gap-1.5">
        <AppText variant="stat">{player.hp}</AppText>
        <AppText variant="label">{`×${player.multiplier}`}</AppText>
      </View>
    </View>
  )
}

/** Compact HP / multiplier strip. Minimal by design: #24 owns the full HUD. */
export function MatchHud({
  names,
  players,
  activePlayer,
  roundNumber,
}: MatchHudProps): React.JSX.Element {
  return (
    <View className="w-full flex-row items-center gap-3 px-4 pt-2">
      <PlayerCard
        name={names[0]}
        player={players[0]}
        active={activePlayer === 0}
        alignEnd={false}
      />
      <AppText variant="label">{`Round ${roundNumber}`}</AppText>
      <PlayerCard
        name={names[1]}
        player={players[1]}
        active={activePlayer === 1}
        alignEnd
      />
    </View>
  )
}
