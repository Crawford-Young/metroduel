import { DEFAULT_GUESS, stepGuess } from '@/lib/duel/guess'
import { MAX_TARGET_BPM, MIN_TARGET_BPM } from '@/lib/duel/types'

describe('DEFAULT_GUESS', () => {
  it('starts mid-range, as the web duel does', () => {
    expect(DEFAULT_GUESS).toBe(120)
  })
})

describe('stepGuess', () => {
  it('moves the guess by the step', () => {
    expect(stepGuess(120, 1)).toBe(121)
    expect(stepGuess(120, -10)).toBe(110)
  })

  it('stops at the top of the BPM range', () => {
    expect(stepGuess(195, 10)).toBe(MAX_TARGET_BPM)
    expect(stepGuess(MAX_TARGET_BPM, 1)).toBe(MAX_TARGET_BPM)
  })

  it('stops at the bottom of the BPM range', () => {
    expect(stepGuess(45, -10)).toBe(MIN_TARGET_BPM)
    expect(stepGuess(MIN_TARGET_BPM, -1)).toBe(MIN_TARGET_BPM)
  })
})
