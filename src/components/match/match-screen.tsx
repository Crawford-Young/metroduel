import { useState } from 'react'
import { ScrollView, View } from 'react-native'

import { AiTurn } from '@/components/match/ai-turn'
import { HumanTurn } from '@/components/match/human-turn'
import { MatchHud } from '@/components/match/match-hud'
import { MatchSetup, type MatchConfig } from '@/components/match/match-setup'
import {
  RevealPlaceholder,
  VictoryPlaceholder,
} from '@/components/match/result-placeholders'
import { useDuelMatch } from '@/hooks/useDuelMatch'
import type { TempoPlayback } from '@/hooks/useTempoPlayback'
import type { DuelState, PlayerIndex } from '@/lib/duel/types'
import { AI_TIER_LABELS } from '@/lib/duel/opponent'
import type { MetaStats, Opponent } from '@/lib/meta/stats'

const HOT_SEAT_NAMES = ['P1', 'P2'] as const

export interface MatchScreenProps {
  readonly stats: MetaStats
  readonly onExit: () => void
  /** The playback hook (useTempoPlayback in the app), injected for tests. */
  readonly useTempoPlaybackImpl: () => TempoPlayback
  /** Drives targets and the AI; must be a stable reference. */
  readonly rng?: () => number
}

function playerNames(opponent: Opponent): readonly [string, string] {
  return opponent === 'hotseat'
    ? HOT_SEAT_NAMES
    : ['You', `${AI_TIER_LABELS[opponent]} AI`]
}

function activePlayer(state: DuelState): PlayerIndex | null {
  if (state.phase === 'p1-turn') return 0
  if (state.phase === 'p2-turn') return 1
  return null
}

/** One match from setup to victory: hot-seat, or player 1 against the AI. */
export function MatchScreen({
  stats,
  onExit,
  useTempoPlaybackImpl,
  rng = Math.random,
}: MatchScreenProps): React.JSX.Element {
  const [config, setConfig] = useState<MatchConfig | null>(null)
  const { state, startMatch, submit, nextRound, rematch } = useDuelMatch(rng)

  if (config === null) {
    return (
      <ScrollView contentContainerClassName="grow items-center justify-center px-6 py-8">
        <MatchSetup
          stats={stats}
          onStart={(next) => {
            setConfig(next)
            startMatch(next.mode)
          }}
        />
      </ScrollView>
    )
  }

  const { opponent } = config
  const names = playerNames(opponent)
  const turnProps = {
    mode: state.mode,
    target: state.target,
    onSubmit: submit,
  }

  const content = ((): React.JSX.Element | null => {
    switch (state.phase) {
      case 'p1-turn':
        return (
          <HumanTurn
            key={`p1-${state.roundNumber}`}
            player={names[0]}
            handoff={opponent === 'hotseat'}
            useTempoPlaybackImpl={useTempoPlaybackImpl}
            {...turnProps}
          />
        )
      case 'p2-turn':
        return opponent === 'hotseat' ? (
          <HumanTurn
            key={`p2-${state.roundNumber}`}
            player={names[1]}
            handoff
            useTempoPlaybackImpl={useTempoPlaybackImpl}
            {...turnProps}
          />
        ) : (
          <AiTurn
            key={`ai-${state.roundNumber}`}
            tier={opponent}
            rng={rng}
            {...turnProps}
          />
        )
      case 'reveal':
        return state.lastResult ? (
          <RevealPlaceholder
            names={names}
            result={state.lastResult}
            onNext={nextRound}
          />
        ) : null
      case 'victory':
        return state.lastResult ? (
          <VictoryPlaceholder
            names={names}
            result={state.lastResult}
            onRematch={rematch}
            onExit={onExit}
          />
        ) : null
      default:
        return null
    }
  })()

  return (
    <View className="flex-1">
      <MatchHud
        names={names}
        players={state.players}
        activePlayer={activePlayer(state)}
        roundNumber={state.roundNumber}
      />
      <ScrollView contentContainerClassName="grow items-center justify-center px-6 py-8">
        {content}
      </ScrollView>
    </View>
  )
}
