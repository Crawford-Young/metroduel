import { MAX_TARGET_BPM, MIN_TARGET_BPM } from './types'

/** Where the guess picker starts: mid-range, as in the web duel. */
export const DEFAULT_GUESS = Math.round((MIN_TARGET_BPM + MAX_TARGET_BPM) / 2)

/** Moves a guess by `delta` BPM, kept inside the target range. */
export function stepGuess(value: number, delta: number): number {
  return Math.min(MAX_TARGET_BPM, Math.max(MIN_TARGET_BPM, value + delta))
}
