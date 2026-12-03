import { AI_TIER_LABELS, highestUnlockedTier } from '@/lib/duel/opponent'
import { emptyStats, type MetaStats } from '@/lib/meta/stats'

function withWins(...beaten: (keyof MetaStats['tiers'])[]): MetaStats {
  const stats = emptyStats()
  const tiers = { ...stats.tiers }
  for (const tier of beaten) tiers[tier] = { wins: 1, losses: 0 }
  return { ...stats, tiers }
}

describe('AI_TIER_LABELS', () => {
  it('names every tier for display', () => {
    expect(AI_TIER_LABELS).toEqual({
      rookie: 'Rookie',
      regular: 'Regular',
      pro: 'Pro',
      maestro: 'Maestro',
    })
  })
})

describe('highestUnlockedTier', () => {
  it('is rookie for a fresh player', () => {
    expect(highestUnlockedTier(emptyStats())).toBe('rookie')
  })

  it('climbs one tier past each beaten tier', () => {
    expect(highestUnlockedTier(withWins('rookie'))).toBe('regular')
    expect(highestUnlockedTier(withWins('rookie', 'regular'))).toBe('pro')
    expect(highestUnlockedTier(withWins('rookie', 'regular', 'pro'))).toBe(
      'maestro',
    )
  })
})
