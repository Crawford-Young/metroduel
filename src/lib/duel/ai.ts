import { MAX_TARGET_BPM, MIN_TARGET_BPM, type DuelMode } from './types'

export type AiTier = 'rookie' | 'regular' | 'pro' | 'maestro'

export const AI_TIERS: readonly AiTier[] = [
  'rookie',
  'regular',
  'pro',
  'maestro',
]

export interface AiTierProfile {
  /** Largest miss (BPM) in guess mode; every whole-BPM miss within ±this is equally likely. */
  readonly guessError: number
  /** Largest miss (BPM) in tap mode. Tapping a shown number is no easier than hearing one, so it matches guessError. */
  readonly tapError: number
  /** Shortest "thinking" pause before the AI answers (ms). */
  readonly minThinkMs: number
  /** Added random pause on top of minThinkMs (ms). */
  readonly thinkJitterMs: number
}

export const AI_TIER_PROFILES: Readonly<Record<AiTier, AiTierProfile>> = {
  rookie: {
    guessError: 40,
    tapError: 40,
    minThinkMs: 1400,
    thinkJitterMs: 1200,
  },
  regular: {
    guessError: 24,
    tapError: 24,
    minThinkMs: 1100,
    thinkJitterMs: 900,
  },
  pro: { guessError: 12, tapError: 12, minThinkMs: 800, thinkJitterMs: 700 },
  maestro: { guessError: 5, tapError: 5, minThinkMs: 600, thinkJitterMs: 500 },
}

export interface AiAnswerInput {
  readonly target: number
  readonly mode: DuelMode
  readonly tier: AiTier
  readonly rng?: () => number
}

/** The AI's answer for a round: the target plus a uniform whole-BPM miss within the tier's band, kept in range. */
export function aiAnswer({
  target,
  mode,
  tier,
  rng = Math.random,
}: AiAnswerInput): number {
  const profile = AI_TIER_PROFILES[tier]
  const band = mode === 'tap' ? profile.tapError : profile.guessError
  // rng() is in [0, 1): floor over 2*band+1 slots gives each integer in [-band, band] equal odds.
  const miss = Math.floor(rng() * (2 * band + 1)) - band
  return Math.min(MAX_TARGET_BPM, Math.max(MIN_TARGET_BPM, target + miss))
}

/** How long the AI "thinks" before answering, in ms. */
export function aiThinkMs(
  tier: AiTier,
  rng: () => number = Math.random,
): number {
  const profile = AI_TIER_PROFILES[tier]
  return profile.minThinkMs + Math.floor(rng() * (profile.thinkJitterMs + 1))
}
