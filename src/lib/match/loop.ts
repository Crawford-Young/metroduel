// MetroDuel's layer over the ported duel engine: damage tallies for the meta
// stats and the Second Wind revive. Every duel action is delegated unchanged
// to duelReducer; only REVIVE is new.
import { duelReducer } from '@/hooks/useDuelMatch'
import { initialPlayer } from '@/lib/duel/scoring'
import { STARTING_HP, type DuelPlayer, type DuelState } from '@/lib/duel/types'
import type { MatchRecord, Opponent } from '@/lib/meta/stats'

/** Health player 1 comes back with after a Second Wind. */
export const REVIVE_HP = STARTING_HP / 2

export type DuelAction = Parameters<typeof duelReducer>[1]

export type MatchLoopAction = DuelAction | { readonly type: 'REVIVE' }

export interface MatchLoopState {
  readonly duel: DuelState
  /** HP player 1 actually took off player 2 this match. */
  readonly damageDealt: number
  /** HP player 2 actually took off player 1 this match. */
  readonly damageTaken: number
  readonly secondWindUsed: boolean
}

export const INITIAL_LOOP_STATE: MatchLoopState = {
  duel: {
    phase: 'setup',
    mode: 'tap',
    target: 0,
    players: [initialPlayer(), initialPlayer()],
    p1Answer: null,
    p2Answer: null,
    lastResult: null,
    roundNumber: 0,
  },
  damageDealt: 0,
  damageTaken: 0,
  secondWindUsed: false,
}

function hpLost(before: DuelPlayer, after: DuelPlayer): number {
  return Math.max(0, before.hp - after.hp)
}

/** Player 1 has just been defeated and hasn't used this match's Second Wind. */
export function canRevive(state: MatchLoopState): boolean {
  return (
    state.duel.phase === 'victory' &&
    state.duel.players[0].hp === 0 &&
    !state.secondWindUsed
  )
}

export function matchLoopReducer(
  state: MatchLoopState,
  action: MatchLoopAction,
): MatchLoopState {
  if (action.type === 'REVIVE') {
    if (!canRevive(state)) return state
    const [p1, p2] = state.duel.players
    return {
      ...state,
      secondWindUsed: true,
      duel: {
        ...state.duel,
        phase: 'reveal',
        players: [{ ...p1, hp: REVIVE_HP }, p2],
      },
    }
  }

  const duel = duelReducer(state.duel, action)
  if (action.type === 'START_MATCH' || action.type === 'REMATCH') {
    return { ...INITIAL_LOOP_STATE, duel }
  }
  return {
    ...state,
    duel,
    damageDealt:
      state.damageDealt + hpLost(state.duel.players[1], duel.players[1]),
    damageTaken:
      state.damageTaken + hpLost(state.duel.players[0], duel.players[0]),
  }
}

/** The meta-store record for a finished match; null while it is still on. */
export function matchRecord(
  state: MatchLoopState,
  opponent: Opponent,
  endedAt: number,
): MatchRecord | null {
  const { duel } = state
  if (duel.phase !== 'victory') return null
  return {
    mode: duel.mode,
    opponent,
    winner: duel.players[0].hp === 0 ? 1 : 0,
    rounds: duel.roundNumber,
    damageDealt: state.damageDealt,
    damageTaken: state.damageTaken,
    endedAt,
  }
}
