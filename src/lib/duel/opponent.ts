import { isTierUnlocked, type MetaStats } from '@/lib/meta/stats'

import { AI_TIERS, type AiTier } from './ai'

/** Display names for the AI ladder. */
export const AI_TIER_LABELS: Readonly<Record<AiTier, string>> = {
  rookie: 'Rookie',
  regular: 'Regular',
  pro: 'Pro',
  maestro: 'Maestro',
}

/** The toughest tier the player may pick: the setup screen's default. */
export function highestUnlockedTier(stats: MetaStats): AiTier {
  return AI_TIERS.reduce<AiTier>(
    (best, tier) => (isTierUnlocked(stats, tier) ? tier : best),
    AI_TIERS[0],
  )
}
