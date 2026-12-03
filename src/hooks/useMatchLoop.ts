import {
  useCallback,
  useEffect,
  useEffectEvent,
  useReducer,
  useRef,
} from 'react'

import { randomTarget } from '@/lib/duel/scoring'
import type { DuelMode, DuelState } from '@/lib/duel/types'
import {
  INITIAL_LOOP_STATE,
  canRevive,
  matchLoopReducer,
  matchRecord,
} from '@/lib/match/loop'
import type { MatchRecord, Opponent } from '@/lib/meta/stats'

export interface UseMatchLoopOptions {
  readonly mode: DuelMode
  readonly opponent: Opponent
  /** Called exactly once per finished match (the meta store's recordMatch). */
  readonly onRecord: (record: MatchRecord) => void
  /** Whether a rewarded ad can be shown right now. */
  readonly canShowAds: () => boolean
  /** Drives the targets; must be a stable reference. */
  readonly rng?: () => number
  /** Clock for the record's endedAt. */
  readonly now?: () => number
}

export interface MatchLoop {
  readonly state: DuelState
  readonly submit: (answer: number) => void
  readonly nextRound: () => void
  /** Records the finished match, then starts a fresh one. */
  readonly rematch: () => void
  /** Second Wind: player 1 back on REVIVE_HP, at the reveal of the lost round. */
  readonly revive: () => void
  /** Solo, player 1 just fell, this match's Second Wind is unused and ads can show. */
  readonly secondWindOffered: boolean
  /** Records the finished match unless it already is. Safe to call repeatedly. */
  readonly finish: () => void
}

/**
 * One match, from player 1's first turn to the end, with MetroDuel's meta on
 * top of the ported duel engine. A finished match is recorded as soon as it is
 * final; while a Second Wind is on offer it isn't yet, so it is recorded when
 * the player leaves it (finish, rematch or unmount) or when the revived match
 * ends.
 */
export function useMatchLoop({
  mode,
  opponent,
  onRecord,
  canShowAds,
  rng = Math.random,
  now = Date.now,
}: UseMatchLoopOptions): MatchLoop {
  const [loop, dispatch] = useReducer(
    matchLoopReducer,
    INITIAL_LOOP_STATE,
    () =>
      matchLoopReducer(INITIAL_LOOP_STATE, {
        type: 'START_MATCH',
        mode,
        target: randomTarget(rng),
      }),
  )
  const recorded = useRef(false)

  const finish = useCallback(() => {
    const record = matchRecord(loop, opponent, now())
    if (record === null || recorded.current) return
    recorded.current = true
    onRecord(record)
  }, [loop, opponent, now, onRecord])

  const secondWindOffered =
    opponent !== 'hotseat' && canRevive(loop) && canShowAds()

  useEffect(() => {
    if (!secondWindOffered) finish()
  }, [secondWindOffered, finish])

  const finishOnUnmount = useEffectEvent(finish)
  useEffect(() => () => finishOnUnmount(), [])

  const submit = useCallback(
    (answer: number) => dispatch({ type: 'SUBMIT', answer }),
    [],
  )
  const nextRound = useCallback(
    () => dispatch({ type: 'NEXT_ROUND', target: randomTarget(rng) }),
    [rng],
  )
  const rematch = useCallback(() => {
    finish()
    recorded.current = false
    dispatch({ type: 'REMATCH', target: randomTarget(rng) })
  }, [finish, rng])
  const revive = useCallback(() => dispatch({ type: 'REVIVE' }), [])

  return {
    state: loop.duel,
    submit,
    nextRound,
    rematch,
    revive,
    secondWindOffered,
    finish,
  }
}
