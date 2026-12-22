import { useEffect, useState } from 'react'

/**
 * How long a button that has just appeared ignores presses: an extra tap on
 * the pad can't skip a handoff or a result, and a second tap on Ready, Next
 * round or Start match can't count as a beat, use up a Listen or submit a guess.
 */
export const ARMING_DELAY_MS = 400

/** False for `delayMs` after the calling component mounts, then true. */
export function useArmed(delayMs: number = ARMING_DELAY_MS): boolean {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setArmed(true), delayMs)
    return () => clearTimeout(timer)
  }, [delayMs])
  return armed
}
