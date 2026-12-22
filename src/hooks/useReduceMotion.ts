import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'

/**
 * Whether to keep things still. True until the OS has answered, so nothing
 * moves first for someone who asked for no motion. Unlike Reanimated's
 * useReducedMotion it follows a change made while the app runs.
 */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(true)

  useEffect(() => {
    // Until a change is heard: that is newer than any answer still on its way.
    let asking = true
    AccessibilityInfo.isReduceMotionEnabled().then(
      (on) => {
        if (asking) setReduce(on)
      },
      () => undefined, // no answer: stay still
    )
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      (on) => {
        asking = false
        setReduce(on)
      },
    )
    return () => {
      asking = false
      subscription.remove()
    }
  }, [])

  return reduce
}
