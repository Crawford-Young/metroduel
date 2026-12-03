import { useCallback, useEffect, useRef } from 'react'

/** Gap between repeats while a stepper is held down. */
export const REPEAT_INTERVAL_MS = 80

export interface RepeatPress {
  readonly onPress: () => void
  readonly onLongPress: () => void
  readonly onPressOut: () => void
}

/**
 * Press handlers for a stepper button: one step per press, and steady repeats
 * once the press turns into a long press, until release or unmount.
 */
export function useRepeatPress(action: () => void): RepeatPress {
  const actionRef = useRef(action)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    actionRef.current = action
  }, [action])

  const stop = useCallback(() => {
    if (timerRef.current !== null) clearInterval(timerRef.current)
    timerRef.current = null
  }, [])

  const onPress = useCallback(() => actionRef.current(), [])

  const onLongPress = useCallback(() => {
    stop()
    actionRef.current()
    timerRef.current = setInterval(
      () => actionRef.current(),
      REPEAT_INTERVAL_MS,
    )
  }, [stop])

  useEffect(() => stop, [stop])

  return { onPress, onLongPress, onPressOut: stop }
}
