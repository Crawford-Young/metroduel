import {
  useCallback,
  useEffect,
  useEffectEvent,
  useReducer,
  useRef,
  useState,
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
   * Called with a defeat as soon as a Second Wind is offered for it, so it
   * survives a killed app (the meta store's setPendingMatch). onRecord always
   * follows unless the app dies first.
   */
  readonly onPending: (record: MatchRecord) => void
  /** Whether a rewarded ad can be shown right now; asked as each answer lands. */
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
  /** Solo, player 1 just fell, this match's Second Wind is unused and ads could show as they fell. */
  readonly secondWindOffered: boolean
  /**
   * This match's Second Wind is used: until the match ends, leaving records
   * the defeat it followed.
   */
  readonly defeatStands: boolean
  /** Records the finished match unless it already is. Safe to call repeatedly. */
  readonly finish: () => void
}

/**
 * One match, from player 1's first turn to the end, with MetroDuel's meta on
 * top of the ported duel engine. A finished match is recorded as soon as it is
 * final. A defeat with a Second Wind on offer isn't final yet: it goes to
 * onPending, and stays the match's result until a revived match ends. If the
 * player leaves before that (finish, rematch or unmount), the defeat is
 * recorded.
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
  // Asked once per answer, not per render: an offer that opened late would
  // follow a defeat already recorded, and one that closed would strand a revive.
  const [adsReady, setAdsReady] = useState(false)
  /** The result to record: set at each victory, and kept through a revive. */
  const result = useRef<MatchRecord | null>(null)
  const recorded = useRef(false)

  const finish = useCallback(() => {
    if (result.current === null || recorded.current) return
    recorded.current = true
    onRecord(result.current)
  }, [onRecord])

  const secondWindOffered =
    opponent !== 'hotseat' && canRevive(loop) && adsReady

  const settle = useEffectEvent(() => {
    // React may re-run the effect after the cleanup below has recorded a
    // defeat; handing it over as pending again would count it twice.
    if (recorded.current) return
    const record = matchRecord(loop, opponent, now())
    if (record === null) return
    result.current = record
    if (secondWindOffered) onPending(record)
    else finish()
  })
  const { phase } = loop.duel
  useEffect(() => settle(), [phase])

  const finishOnUnmount = useEffectEvent(finish)
  useEffect(() => () => finishOnUnmount(), [])

  const submit = useCallback(
    (answer: number) => {
      setAdsReady(canShowAds())
      dispatch({ type: 'SUBMIT', answer })
    },
    [canShowAds],
  )
  const nextRound = useCallback(
    () => dispatch({ type: 'NEXT_ROUND', target: randomTarget(rng) }),
    [rng],
  )
  const rematch = useCallback(() => {
    finish()
    recorded.current = false
    result.current = null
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
    defeatStands: loop.secondWindUsed,
    finish,
  }
}
