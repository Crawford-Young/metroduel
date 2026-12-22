import { StyleSheet, View } from 'react-native'
import Animated, { type CSSAnimationProperties } from 'react-native-reanimated'

import { useReduceMotion } from '@/hooks/useReduceMotion'

/** Taps in a turn, and pips in a row. */
export const BEATS = 4

const PIPS = Array.from({ length: BEATS }, (_, beat) => beat)

// The same border either way, so filling a pip moves nothing.
const PIP = 'h-4 w-4 overflow-hidden rounded-full border-2'
const LIT =
  'border-accent bg-accent dark:border-accent-dark dark:bg-accent-dark'
const RING = 'border-accent dark:border-accent-dark'
const EMPTY = 'border-border dark:border-border-dark'

export interface TapPipsProps {
  readonly taps: number
}

/** Four beats as pips, one filled per tap; read out as "2 of 4 taps". */
export function TapPips({ taps }: TapPipsProps): React.JSX.Element {
  return (
    <View
      accessible
      accessibilityLabel={`${taps} of ${BEATS} taps`}
      className="flex-row gap-3"
    >
      {PIPS.map((beat) => (
        <View
          key={beat}
          testID="beat-pip"
          className={`${PIP} ${beat < taps ? LIT : EMPTY}`}
        />
      ))}
    </View>
  )
}

const BEAT_MS = 300

/** Lights one pip for its beat of the bar. Runs off the JS thread. */
const pulse = (beat: number) =>
  ({
    animationName: {
      '0%': { opacity: 0 },
      '6%': { opacity: 1 },
      '30%': { opacity: 0 },
      '100%': { opacity: 0 },
    },
    animationDuration: BEATS * BEAT_MS,
    animationDelay: beat * BEAT_MS,
    animationIterationCount: 'infinite',
    // Dark until its first beat comes round.
    animationFillMode: 'backwards',
  }) satisfies CSSAnimationProperties

const PULSES = PIPS.map(pulse)

/**
 * Four pips lighting up in turn, as a waiting sign; empty rings with Reduce
 * Motion.
 */
export function PulsePips(): React.JSX.Element {
  const still = useReduceMotion()
  return (
    <View className="flex-row gap-3">
      {PIPS.map((beat) => (
        <View key={beat} testID="beat-pip" className={`${PIP} ${RING}`}>
          {still ? null : (
            <Animated.View
              testID="pip-pulse"
              style={[StyleSheet.absoluteFill, PULSES[beat]]}
            >
              <View className="flex-1 bg-accent dark:bg-accent-dark" />
            </Animated.View>
          )}
        </View>
      ))}
    </View>
  )
}
