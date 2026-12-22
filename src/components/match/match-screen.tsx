import { useState } from 'react'
import { ScrollView, View } from 'react-native'

import { AiTurn } from '@/components/match/ai-turn'
import { HumanTurn } from '@/components/match/human-turn'
import { MatchHud, useLeaveQuestion } from '@/components/match/match-hud'
import { MatchReveal } from '@/components/match/match-reveal'
import { MatchSetup, type MatchConfig } from '@/components/match/match-setup'
import { MatchStage, StageHeader } from '@/components/match/match-stage'
import {
  MatchVictory,
  type VictoryPending,
} from '@/components/match/match-victory'
import { YOU } from '@/components/match/round-summary'
import { useLargeText } from '@/hooks/useLargeText'
import { useMatchLoop } from '@/hooks/useMatchLoop'
import type { TempoPlayback } from '@/hooks/useTempoPlayback'
import type { DuelState, PlayerIndex } from '@/lib/duel/types'
import { AI_TIER_LABELS } from '@/lib/duel/opponent'
import type { MatchRecord, MetaStats, Opponent } from '@/lib/meta/stats'

const HOT_SEAT_NAMES = ['P1', 'P2'] as const

/** The slice of the app's ads (appAds) a match uses; a fake in tests. */
export interface MatchAds {
  /** A rewarded ad could be shown right now: gates the Second Wind offer. */
  readonly canShowAds: () => boolean
  /** Resolves true only if the player earned the reward. */
  readonly showRewarded: () => Promise<boolean>
  /** The next showPostMatchInterstitial() will try to show an ad. */
  readonly isInterstitialDue: () => boolean
  /** Call once per finished match on leaving it; may show an interstitial. */
  readonly showPostMatchInterstitial: () => Promise<boolean>
}

interface MatchServices {
  readonly onExit: () => void
  /** Stores a finished match (the meta store's recordMatch). */
  readonly onRecord: (record: MatchRecord) => void
  /** Saves a defeat a Second Wind may still overturn (setPendingMatch). */
  readonly onPending: (record: MatchRecord) => void
  readonly ads: MatchAds
  /** The playback hook (useTempoPlayback in the app), injected for tests. */
  readonly useTempoPlaybackImpl: () => TempoPlayback
  /** The tap vibration hook (useTapHaptic in the app), injected likewise. */
  readonly useTapHapticImpl: () => () => void
  /** Drives targets and the AI; must be a stable reference. */
  readonly rng?: () => number
  /** Clock for the match record. */
  readonly now?: () => number
}

export interface MatchScreenProps extends MatchServices {
  readonly stats: MetaStats
  /** The setup is done and play begins; from here only Exit leaves. */
  readonly onStart: () => void
}

function playerNames(opponent: Opponent): readonly [string, string] {
  return opponent === 'hotseat'
    ? HOT_SEAT_NAMES
    : [YOU, `${AI_TIER_LABELS[opponent]} AI`]
}

function activePlayer(state: DuelState): PlayerIndex | null {
  if (state.phase === 'p1-turn') return 0
  if (state.phase === 'p2-turn') return 1
  return null
}

/** One match from setup to victory: hot-seat, or player 1 against the AI. */
export function MatchScreen({
  stats,
  onStart,
  rng = Math.random,
  ...services
}: MatchScreenProps): React.JSX.Element {
  const [config, setConfig] = useState<MatchConfig | null>(null)

  if (config === null) {
    return (
      <ScrollView contentContainerClassName="grow">
        <MatchSetup
          stats={stats}
          onStart={(picked) => {
            onStart()
            setConfig(picked)
          }}
          onBack={services.onExit}
        />
      </ScrollView>
    )
  }
  return <MatchPlay config={config} rng={rng} {...services} />
}

interface MatchPlayProps extends MatchServices {
  readonly config: MatchConfig
  readonly rng: () => number
}

function MatchPlay({
  config,
  onExit,
  onRecord,
  onPending,
  ads,
  useTempoPlaybackImpl,
  useTapHapticImpl,
  rng,
  now,
}: MatchPlayProps): React.JSX.Element {
  const { opponent } = config
  const loop = useMatchLoop({
    mode: config.mode,
    opponent,
    onRecord,
    onPending,
    canShowAds: ads.canShowAds,
    rng,
    now,
  })
  const { state } = loop
  // What the victory screen waits on; its buttons are disabled meanwhile.
  const [pending, setPending] = useState<VictoryPending>('none')
  const [noReward, setNoReward] = useState(false)
  const largeText = useLargeText()
  const over = state.phase === 'victory'
  const question = useLeaveQuestion({ over, defeatStands: loop.defeatStands })
  const names = playerNames(opponent)

  /** Leaves the finished match: record it, maybe an interstitial, then go. */
  const leave = async (next: () => void): Promise<void> => {
    setPending(ads.isInterstitialDue() ? 'ad' : 'leaving')
    setNoReward(false)
    loop.finish()
    await ads.showPostMatchInterstitial()
    setPending('none')
    next()
  }

  const secondWind = async (): Promise<void> => {
    setPending('second-wind')
    setNoReward(false)
    const earned = await ads.showRewarded()
    setPending('none')
    if (earned) loop.revive()
    else setNoReward(true)
  }

  const turnProps = {
    mode: state.mode,
    target: state.target,
    onSubmit: loop.submit,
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
            useTapHapticImpl={useTapHapticImpl}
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
            useTapHapticImpl={useTapHapticImpl}
            {...turnProps}
          />
        ) : (
          <MatchStage>
            <AiTurn
              key={`ai-${state.roundNumber}`}
              tier={opponent}
              rng={rng}
              {...turnProps}
            />
          </MatchStage>
        )
      case 'reveal':
        return state.lastResult ? (
          <MatchReveal
            names={names}
            result={state.lastResult}
            onNext={loop.nextRound}
          />
        ) : null
      case 'victory':
        return state.lastResult ? (
          <MatchVictory
            names={names}
            winner={state.players[0].hp === 0 ? 1 : 0}
            rounds={state.roundNumber}
            result={state.lastResult}
            pending={pending}
            secondWind={
              loop.secondWindOffered
                ? { onAccept: () => void secondWind(), noReward }
                : null
            }
            onRematch={() => void leave(loop.rematch)}
            onExit={() => void leave(onExit)}
          />
        ) : null
      default:
        return null
    }
  })()

  const hud = (
    <MatchHud
      names={names}
      players={state.players}
      activePlayer={activePlayer(state)}
      roundNumber={state.roundNumber}
      onExit={over ? null : onExit}
      question={question}
    />
  )
  // The content keeps its place in the tree either way, so changing the text
  // size mid-turn doesn't restart the turn.
  return (
    <View className="flex-1">
      {largeText ? null : hud}
      <StageHeader value={largeText ? hud : null}>{content}</StageHeader>
    </View>
  )
}
