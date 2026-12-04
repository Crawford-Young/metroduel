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
  /**
   * Called once with a solo defeat when the Second Wind is offered, so it
   * outlives a killed app (the meta store's setPendingMatch). onRecord later
   * replaces it with the match's final result.
   */
  readonly onPending?: (record: MatchRecord) => void
  /** Whether a rewarded ad can be shown right now. */
  readonly canShowAds: () => boolean
  /** Drives the targets; must be a stable reference. */
  readonly rng?: () => number
  /** Clock for the record's endedAt, read when the match ends. */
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
 * final. A defeat with a Second Wind on offer isn't final yet: it goes to
 * onPending at once, and stays the match's result until a revived match ends.
 * If the player leaves first (finish, rematch or unmount), the defeat is what
 * gets recorded.
 */
export function useMatchLoop({
  mode,
  opponent,
  onRecord,
  onPending,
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
  /** This match's record, stamped when it reaches victory; null while on. */
  const ended = useRef<MatchRecord | null>(null)
  /** The defeat handed to onPending, if a Second Wind was offered. */
  const pending = useRef<MatchRecord | null>(null)
  const recorded = useRef(false)

  const finish = useCallback(() => {
    const record = ended.current ?? pending.current
    if (record === null || recorded.current) return
    recorded.current = true
    onRecord(record)
  }, [onRecord])

  const secondWindOffered =
    opponent !== 'hotseat' && canRevive(loop) && canShowAds()

  useEffect(() => {
    ended.current =
      loop.duel.phase === 'victory'
        ? (ended.current ?? matchRecord(loop, opponent, now()))
        : null
    const record = ended.current
    if (record === null) return
    if (!secondWindOffered) finish()
    else if (pending.current === null) {
      pending.current = record
      onPending?.(record)
    }
  }, [loop, opponent, now, secondWindOffered, finish, onPending])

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
    ended.current = null
    pending.current = null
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
