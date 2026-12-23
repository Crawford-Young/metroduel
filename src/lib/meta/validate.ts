// Hand-written guards for the persisted meta blob: storage can hold anything,
// and a cast would let a null tier or record throw long after launch.
import { AI_TIERS } from '@/lib/duel/ai'
import type { DuelMode } from '@/lib/duel/types'
import {
  RECENT_MATCHES_LIMIT,
  type MatchRecord,
  type MetaStats,
  type Opponent,
  type TierStats,
} from '@/lib/meta/stats'

const DUEL_MODES: readonly DuelMode[] = ['tap', 'guess']
const OPPONENTS: readonly Opponent[] = [...AI_TIERS, 'hotseat']

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

/** A copy of `value` holding only MatchRecord's fields, or null if any is bad. */
export function parseMatchRecord(value: unknown): MatchRecord | null {
  if (!isObject(value)) return null
  const { winner, rounds, damageDealt, damageTaken, endedAt } = value
  const mode = DUEL_MODES.find((known) => known === value.mode)
  const opponent = OPPONENTS.find((known) => known === value.opponent)
  if (
    mode === undefined ||
    opponent === undefined ||
    (winner !== 0 && winner !== 1) ||
    !isCount(rounds) ||
    !isCount(damageDealt) ||
    !isCount(damageTaken) ||
    !isCount(endedAt)
  ) {
    return null
  }
  return {
    mode,
    opponent,
    winner,
    rounds,
    damageDealt,
    damageTaken,
    endedAt,
  }
}

/** A half-bad tally is reset whole: its two counts only mean something together. */
function parseTier(value: unknown, fallback: TierStats): TierStats {
  if (!isObject(value)) return fallback
  const { wins, losses } = value
  return isCount(wins) && isCount(losses) ? { wins, losses } : fallback
}

/** Rebuilds stats field by field, taking `fallback` wherever `value` is unusable. */
export function parseStats(value: unknown, fallback: MetaStats): MetaStats {
  const saved = isObject(value) ? value : {}
  const tiers = isObject(saved.tiers) ? saved.tiers : {}
  const count = (field: unknown, other: number): number =>
    isCount(field) ? field : other
  return {
    matchesPlayed: count(saved.matchesPlayed, fallback.matchesPlayed),
    hotSeatMatches: count(saved.hotSeatMatches, fallback.hotSeatMatches),
    soloStreak: count(saved.soloStreak, fallback.soloStreak),
    bestSoloStreak: count(saved.bestSoloStreak, fallback.bestSoloStreak),
    tiers: {
      rookie: parseTier(tiers.rookie, fallback.tiers.rookie),
      regular: parseTier(tiers.regular, fallback.tiers.regular),
      pro: parseTier(tiers.pro, fallback.tiers.pro),
      maestro: parseTier(tiers.maestro, fallback.tiers.maestro),
    },
    recent: Array.isArray(saved.recent)
      ? saved.recent
          .map(parseMatchRecord)
          .filter((match) => match !== null)
          .slice(0, RECENT_MATCHES_LIMIT)
      : fallback.recent,
  }
}
