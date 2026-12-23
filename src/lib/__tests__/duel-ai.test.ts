import { AI_TIERS, AI_TIER_PROFILES, aiAnswer, aiThinkMs } from '@/lib/duel/ai'
import { MAX_TARGET_BPM, MIN_TARGET_BPM } from '@/lib/duel/types'

// Math.random() is in [0, 1): TOP is the largest value it can return.
const TOP = 1 - Number.EPSILON

const fixed =
  (value: number): (() => number) =>
  () =>
    value

describe('aiAnswer', () => {
  it('spans exactly target ± band in guess mode', () => {
    expect(
      aiAnswer({ target: 120, mode: 'guess', tier: 'rookie', rng: fixed(0) }),
    ).toBe(80)
    expect(
      aiAnswer({ target: 120, mode: 'guess', tier: 'rookie', rng: fixed(TOP) }),
    ).toBe(160)
  })

  it('spans exactly target ± band in tap mode', () => {
    expect(
      aiAnswer({ target: 120, mode: 'tap', tier: 'regular', rng: fixed(0) }),
    ).toBe(96)
    expect(
      aiAnswer({ target: 120, mode: 'tap', tier: 'regular', rng: fixed(TOP) }),
    ).toBe(144)
  })

  it('maps mid-range rng values to whole-BPM answers', () => {
    // rookie guess: 81 slots for misses -40..40; 0.26 * 81 = 21.06 -> slot 21 -> miss -19
    const answer = aiAnswer({
      target: 120,
      mode: 'guess',
      tier: 'rookie',
      rng: fixed(0.26),
    })
    expect(answer).toBe(101)
    expect(Number.isInteger(answer)).toBe(true)
  })

  it('gives every miss in the band equal odds', () => {
    const band = AI_TIER_PROFILES.pro.guessError
    const slots = 2 * band + 1
    const counts = new Map<number, number>()
    for (let i = 0; i < slots; i++) {
      const miss =
        aiAnswer({
          target: 120,
          mode: 'guess',
          tier: 'pro',
          rng: fixed((i + 0.5) / slots),
        }) - 120
      counts.set(miss, (counts.get(miss) ?? 0) + 1)
    }
    expect([...counts.keys()].sort((a, b) => a - b)).toEqual(
      Array.from({ length: slots }, (_, i) => i - band),
    )
    expect([...counts.values()].every((n) => n === 1)).toBe(true)
  })

  it('clamps to the playable BPM range', () => {
    expect(
      aiAnswer({ target: 195, mode: 'guess', tier: 'rookie', rng: fixed(TOP) }),
    ).toBe(MAX_TARGET_BPM)
    expect(
      aiAnswer({ target: 45, mode: 'guess', tier: 'rookie', rng: fixed(0) }),
    ).toBe(MIN_TARGET_BPM)
  })

  it('misses by as much in tap mode as in guess mode, in every tier', () => {
    for (const tier of AI_TIERS) {
      const { tapError, guessError } = AI_TIER_PROFILES[tier]
      expect(tapError).toBe(guessError)
    }
  })

  it('gets strictly more accurate tier by tier in both modes', () => {
    for (const mode of ['tap', 'guess'] as const) {
      const misses = AI_TIERS.map(
        (tier) => aiAnswer({ target: 120, mode, tier, rng: fixed(TOP) }) - 120,
      )
      expect([...misses].sort((a, b) => b - a)).toEqual(misses)
      expect(new Set(misses).size).toBe(AI_TIERS.length)
    }
  })

  it('defaults to Math.random', () => {
    // pro tap: band 12, 25 slots; 0.75 * 25 = 18.75 -> slot 18 -> miss +6
    const spy = jest.spyOn(Math, 'random').mockReturnValue(0.75)
    try {
      expect(aiAnswer({ target: 100, mode: 'tap', tier: 'pro' })).toBe(106)
    } finally {
      spy.mockRestore()
    }
  })
})

describe('aiThinkMs', () => {
  it('ranges from the tier minimum to minimum plus jitter, in whole ms', () => {
    const { minThinkMs, thinkJitterMs } = AI_TIER_PROFILES.pro
    expect(aiThinkMs('pro', fixed(0))).toBe(minThinkMs)
    expect(aiThinkMs('pro', fixed(TOP))).toBe(minThinkMs + thinkJitterMs)
    expect(Number.isInteger(aiThinkMs('pro', fixed(0.3333)))).toBe(true)
  })

  it('defaults to Math.random', () => {
    const spy = jest.spyOn(Math, 'random').mockReturnValue(0.5)
    try {
      const { minThinkMs, thinkJitterMs } = AI_TIER_PROFILES.maestro
      expect(aiThinkMs('maestro')).toBe(
        minThinkMs + Math.floor(0.5 * (thinkJitterMs + 1)),
      )
    } finally {
      spy.mockRestore()
    }
  })
})
