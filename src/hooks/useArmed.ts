import { useEffect, useState } from 'react'

/**
 * How long a button that appears under the tap pad ignores presses: an
 * over-eager extra tap can't skip a handoff or a result.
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
