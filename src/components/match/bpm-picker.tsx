import {
  Pressable,
  Text,
  View,
  type AccessibilityActionEvent,
} from 'react-native'

import { AppText } from '@/components/ui/text'
import { useRepeatPress } from '@/hooks/useRepeatPress'
import { stepGuess } from '@/lib/duel/guess'
import { BPM_RANGE, MAX_TARGET_BPM, MIN_TARGET_BPM } from '@/lib/duel/types'

const FINE_STEP = 1
const COARSE_STEP = 10

const ACCESSIBILITY_ACTIONS = [
  { name: 'increment' },
  { name: 'decrement' },
] as const

export interface BpmPickerProps {
  readonly value: number
  /** A state setter: steps arrive as updates, so held repeats never drop one. */
  readonly onChange: React.Dispatch<React.SetStateAction<number>>
}

interface StepperProps {
  readonly delta: number
  readonly onStep: (delta: number) => void
}

function Stepper({ delta, onStep }: StepperProps): React.JSX.Element {
  const press = useRepeatPress(() => onStep(delta))
  const size = Math.abs(delta)
  const coarse = size === COARSE_STEP
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${delta > 0 ? 'Raise' : 'Lower'} by ${size}`}
      onPress={press.onPress}
      onLongPress={press.onLongPress}
      onPressOut={press.onPressOut}
      className={`h-14 items-center justify-center rounded-full border border-border active:opacity-70 dark:border-border-dark ${
        coarse ? 'w-16' : 'w-14 bg-muted dark:bg-muted-dark'
      }`}
    >
      <Text className="font-mono text-base font-semibold tabular-nums text-foreground dark:text-foreground-dark">
        {delta > 0 ? `+${size}` : `−${size}`}
      </Text>
    </Pressable>
  )
}

/**
 * The guess input: React Native has no range input, so the value moves by
 * ±1 / ±10 steppers (hold to repeat). The readout is the accessible
 * "adjustable" element: VoiceOver swipes up/down step it by one.
 */
export function BpmPicker({
  value,
  onChange,
}: BpmPickerProps): React.JSX.Element {
  const step = (delta: number): void =>
    onChange((current) => stepGuess(current, delta))
  const onAccessibilityAction = (event: AccessibilityActionEvent): void => {
    step(event.nativeEvent.actionName === 'increment' ? FINE_STEP : -FINE_STEP)
  }
  const percent = ((value - MIN_TARGET_BPM) / BPM_RANGE) * 100

  return (
    <View className="w-full items-center gap-4">
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Your guess"
        accessibilityValue={{
          min: MIN_TARGET_BPM,
          max: MAX_TARGET_BPM,
          now: value,
          text: `${value} BPM`,
        }}
        accessibilityActions={ACCESSIBILITY_ACTIONS}
        onAccessibilityAction={onAccessibilityAction}
        className="w-full items-center gap-3"
      >
        <View className="flex-row items-baseline gap-2">
          <AppText variant="number">{value}</AppText>
          <AppText variant="label">BPM</AppText>
        </View>
        <View className="h-1.5 w-full overflow-hidden rounded-full bg-muted dark:bg-muted-dark">
          <View
            className="h-full rounded-full bg-accent dark:bg-accent-dark"
            style={{ width: `${percent}%` }}
          />
        </View>
        <View className="w-full flex-row justify-between">
          <AppText variant="label">{MIN_TARGET_BPM}</AppText>
          <AppText variant="label">{MAX_TARGET_BPM}</AppText>
        </View>
      </View>
      <View className="flex-row items-center gap-3">
        <Stepper delta={-COARSE_STEP} onStep={step} />
        <Stepper delta={-FINE_STEP} onStep={step} />
        <Stepper delta={FINE_STEP} onStep={step} />
        <Stepper delta={COARSE_STEP} onStep={step} />
      </View>
    </View>
  )
}
