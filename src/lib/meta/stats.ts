import { AI_TIERS, type AiTier } from '@/lib/duel/ai'
import type { DuelMode, PlayerIndex } from '@/lib/duel/types'

/** Who player 2 was: the AI at a tier, or a second human on the same phone. */
export type Opponent = AiTier | 'hotseat'

export interface MatchRecord {
  readonly mode: DuelMode
  readonly opponent: Opponent
  /** Player 1 is always the phone's owner in solo play. */
  readonly winner: PlayerIndex
  readonly rounds: number
  /** HP player 1 took off player 2 over the match. */
  readonly damageDealt: number
  /** HP player 2 took off player 1 over the match. */
  readonly damageTaken: number
  /** Unix ms when the match ended. */
  readonly endedAt: number
}

export interface TierStats {
  readonly wins: number
  readonly losses: number
}

export interface MetaStats {
  readonly matchesPlayed: number
  readonly hotSeatMatches: number
  readonly soloStreak: number
  readonly bestSoloStreak: number
  readonly tiers: Readonly<Record<AiTier, TierStats>>
  /** Most recent first, capped at RECENT_MATCHES_LIMIT. */
  readonly recent: readonly MatchRecord[]
}

export const RECENT_MATCHES_LIMIT = 20

const emptyTier = (): TierStats => ({ wins: 0, losses: 0 })

export function emptyStats(): MetaStats {
  return {
    matchesPlayed: 0,
    hotSeatMatches: 0,
    soloStreak: 0,
    bestSoloStreak: 0,
    tiers: {
      rookie: emptyTier(),
      regular: emptyTier(),
      pro: emptyTier(),
      maestro: emptyTier(),
    },
    recent: [],
  }
}

/** Folds one finished match into the stats. Pure: returns a new object. */
export function recordMatch(stats: MetaStats, match: MatchRecord): MetaStats {
  const base: MetaStats = {
    ...stats,
    matchesPlayed: stats.matchesPlayed + 1,
    recent: [match, ...stats.recent].slice(0, RECENT_MATCHES_LIMIT),
  }
  if (match.opponent === 'hotseat') {
    return { ...base, hotSeatMatches: stats.hotSeatMatches + 1 }
  }
  const won = match.winner === 0
  const tier = stats.tiers[match.opponent]
  const soloStreak = won ? stats.soloStreak + 1 : 0
  return {
    ...base,
    soloStreak,
    bestSoloStreak: Math.max(stats.bestSoloStreak, soloStreak),
    tiers: {
      ...stats.tiers,
      [match.opponent]: won
        ? { ...tier, wins: tier.wins + 1 }
        : { ...tier, losses: tier.losses + 1 },
    },
  }
}

/**
 * A tier unlocks once the tier below it has been beaten. Rookie is always open.
 * Unlocks derive from tier wins, so resetting stats re-locks the ladder.
 */
export function isTierUnlocked(stats: MetaStats, tier: AiTier): boolean {
  const index = AI_TIERS.indexOf(tier)
  return index === 0 || stats.tiers[AI_TIERS[index - 1]].wins > 0
}
