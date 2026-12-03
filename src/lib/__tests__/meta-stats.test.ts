import {
  RECENT_MATCHES_LIMIT,
  emptyStats,
  isTierUnlocked,
  recordMatch,
  type MatchRecord,
} from '@/lib/meta/stats'

const match = (overrides: Partial<MatchRecord> = {}): MatchRecord => ({
  mode: 'tap',
  opponent: 'rookie',
  winner: 0,
  rounds: 3,
  damageDealt: 160,
  damageTaken: 40,
  endedAt: 1000,
  ...overrides,
})

describe('recordMatch', () => {
  it('counts a solo win against its tier and extends the streak', () => {
    const stats = recordMatch(emptyStats(), match())
    expect(stats.matchesPlayed).toBe(1)
    expect(stats.tiers.rookie).toEqual({ wins: 1, losses: 0 })
    expect(stats.soloStreak).toBe(1)
    expect(stats.bestSoloStreak).toBe(1)
    expect(stats.hotSeatMatches).toBe(0)
  })

  it('counts a solo loss, breaks the streak and keeps the best streak', () => {
    let stats = recordMatch(emptyStats(), match())
    stats = recordMatch(stats, match())
    stats = recordMatch(stats, match({ opponent: 'pro', winner: 1 }))
    expect(stats.tiers.pro).toEqual({ wins: 0, losses: 1 })
    expect(stats.tiers.rookie).toEqual({ wins: 2, losses: 0 })
    expect(stats.soloStreak).toBe(0)
    expect(stats.bestSoloStreak).toBe(2)
  })

  it('counts hot-seat matches without touching solo stats', () => {
    const before = recordMatch(emptyStats(), match())
    const stats = recordMatch(before, match({ opponent: 'hotseat', winner: 1 }))
    expect(stats.matchesPlayed).toBe(2)
    expect(stats.hotSeatMatches).toBe(1)
    expect(stats.soloStreak).toBe(1)
    expect(stats.tiers).toEqual(before.tiers)
  })

  it('keeps the full record, damage included, in recent', () => {
    const record = match({ damageDealt: 77, damageTaken: 12 })
    expect(recordMatch(emptyStats(), record).recent).toEqual([record])
  })

  it('gives every tier its own empty tally', () => {
    const { tiers } = emptyStats()
    expect(tiers.rookie).not.toBe(tiers.regular)
  })

  it('keeps the newest matches first, capped', () => {
    let stats = emptyStats()
    for (let i = 0; i < RECENT_MATCHES_LIMIT + 5; i++) {
      stats = recordMatch(stats, match({ endedAt: i }))
    }
    expect(stats.recent).toHaveLength(RECENT_MATCHES_LIMIT)
    expect(stats.recent[0].endedAt).toBe(RECENT_MATCHES_LIMIT + 4)
  })

  it('does not mutate its input', () => {
    const stats = emptyStats()
    recordMatch(stats, match())
    expect(stats).toEqual(emptyStats())
  })
})

describe('isTierUnlocked', () => {
  it('opens only rookie on a fresh profile', () => {
    const stats = emptyStats()
    expect(isTierUnlocked(stats, 'rookie')).toBe(true)
    expect(isTierUnlocked(stats, 'regular')).toBe(false)
    expect(isTierUnlocked(stats, 'maestro')).toBe(false)
  })

  it('needs a win against the tier directly below, not just any wins', () => {
    let stats = recordMatch(emptyStats(), match())
    stats = recordMatch(stats, match())
    expect(isTierUnlocked(stats, 'pro')).toBe(false)

    const skipped = recordMatch(emptyStats(), match({ opponent: 'regular' }))
    expect(isTierUnlocked(skipped, 'pro')).toBe(true)
    expect(isTierUnlocked(skipped, 'regular')).toBe(false)
  })

  it('opens the next tier after a win, not after a loss', () => {
    const lost = recordMatch(emptyStats(), match({ winner: 1 }))
    expect(isTierUnlocked(lost, 'regular')).toBe(false)
    const won = recordMatch(lost, match())
    expect(isTierUnlocked(won, 'regular')).toBe(true)
    expect(isTierUnlocked(won, 'pro')).toBe(false)
  })
})
