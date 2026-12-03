import { AI_TIERS, AI_TIER_PROFILES, aiAnswer, aiThinkMs } from '@/lib/duel/ai'
import { MAX_TARGET_BPM, MIN_TARGET_BPM } from '@/lib/duel/types'

const fixed =
  (value: number): (() => number) =>
  () =>
    value

describe('aiAnswer', () => {
  it('answers the exact target when the rng sits at the midpoint', () => {
    expect(
      aiAnswer({ target: 120, mode: 'guess', tier: 'rookie', rng: fixed(0.5) }),
    ).toBe(120)
  })

  it('misses by at most the tier band in guess mode', () => {
    expect(
      aiAnswer({ target: 120, mode: 'guess', tier: 'rookie', rng: fixed(1) }),
    ).toBe(160)
    expect(
      aiAnswer({ target: 120, mode: 'guess', tier: 'rookie', rng: fixed(0) }),
    ).toBe(80)
  })

  it('uses the tighter tap band in tap mode', () => {
    expect(
      aiAnswer({ target: 120, mode: 'tap', tier: 'regular', rng: fixed(1) }),
    ).toBe(134)
    expect(
      aiAnswer({ target: 120, mode: 'tap', tier: 'regular', rng: fixed(0) }),
    ).toBe(106)
  })

  it('clamps to the playable BPM range', () => {
    expect(
      aiAnswer({ target: 195, mode: 'guess', tier: 'rookie', rng: fixed(1) }),
    ).toBe(MAX_TARGET_BPM)
    expect(
      aiAnswer({ target: 45, mode: 'guess', tier: 'rookie', rng: fixed(0) }),
    ).toBe(MIN_TARGET_BPM)
  })

  it('gets more accurate tier by tier in both modes', () => {
    for (const mode of ['tap', 'guess'] as const) {
      const misses = AI_TIERS.map(
        (tier) => aiAnswer({ target: 120, mode, tier, rng: fixed(1) }) - 120,
      )
      expect([...misses].sort((a, b) => b - a)).toEqual(misses)
      expect(new Set(misses).size).toBe(AI_TIERS.length)
    }
  })

  it('defaults to Math.random', () => {
    const spy = jest.spyOn(Math, 'random').mockReturnValue(0.5)
    try {
      expect(aiAnswer({ target: 100, mode: 'tap', tier: 'pro' })).toBe(100)
    } finally {
      spy.mockRestore()
    }
  })
})

describe('aiThinkMs', () => {
  it('ranges from the tier minimum to minimum plus jitter', () => {
    const { minThinkMs, thinkJitterMs } = AI_TIER_PROFILES.pro
    expect(aiThinkMs('pro', fixed(0))).toBe(minThinkMs)
    expect(aiThinkMs('pro', fixed(1))).toBe(minThinkMs + thinkJitterMs)
  })

  it('defaults to Math.random', () => {
    const spy = jest.spyOn(Math, 'random').mockReturnValue(0)
    try {
      expect(aiThinkMs('maestro')).toBe(AI_TIER_PROFILES.maestro.minThinkMs)
    } finally {
      spy.mockRestore()
    }
  })
})
