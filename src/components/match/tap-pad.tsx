import { StyleSheet, View, type PressableProps } from 'react-native'
import Animated, { type CSSAnimationProperties } from 'react-native-reanimated'

import { ArmedButton } from '@/components/match/armed-button'
import { useReduceMotion } from '@/hooks/useReduceMotion'

// react-native-web holds onPressIn back 50 ms (and drops it for a quicker tap)
// unless delayPressIn is 0. Native Pressable already fires on touch-down; the
// prop is web-only, so it is absent from RN's Pressable types.
const IMMEDIATE_PRESS_IN = { delayPressIn: 0 } as Partial<PressableProps>

// The pad's share of the ring's width (h-48 in h-56): the pulse starts at the
// pad's edge and spreads out to the ring.
const PAD_SCALE = 48 / 56

const PULSE = {
  animationName: {
    from: { opacity: 1, transform: [{ scale: PAD_SCALE }] },
    to: { opacity: 0, transform: [{ scale: 1 }] },
  },
  animationDuration: 350,
  animationTimingFunction: 'ease-out',
  animationFillMode: 'forwards',
} satisfies CSSAnimationProperties

export interface TapPadProps {
  readonly taps: number
  readonly onTap: () => void
  /** Touch feedback, fired after onTap so it can't delay the timestamp. */
  readonly vibrate: () => void
}

/**
 * The tap pad inside its ring. Each tap sends one pulse out to the ring; it
 * never pulses by itself, which would be a metronome at the wrong tempo. The
 * pulse is drawn after the tap is timed and animates off the JS thread, so it
 * can't delay a timestamp.
 */
export function TapPad({
  taps,
  onTap,
  vibrate,
}: TapPadProps): React.JSX.Element {
  const still = useReduceMotion()
  return (
    <View className="h-56 w-56 items-center justify-center">
      <View
        testID="tap-ring"
        pointerEvents="none"
        className="absolute inset-0 rounded-full border-2 border-border dark:border-border-dark"
      />
      {taps > 0 && !still ? (
        <Animated.View
          key={taps}
          testID="tap-pulse"
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, PULSE]}
        >
          <View className="flex-1 rounded-full border-4 border-accent dark:border-accent-dark" />
        </Animated.View>
      ) : null}
      {/* Taps land on press-in: touch-down is the beat, not the release. */}
      <ArmedButton
        label="Tap"
        onPressIn={() => {
          onTap()
          vibrate()
        }}
        className="h-48 w-48"
        {...IMMEDIATE_PRESS_IN}
      />
    </View>
  )
}
