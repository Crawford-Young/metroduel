import { Pressable, View, type ViewProps } from 'react-native'

import { minTarget } from './min-target'
import { AppText } from './text'

export interface ChoiceGroupProps extends ViewProps {
  readonly label: string
  readonly className?: string
}

/** A labelled radio group: the micro-label plus its options. */
export function ChoiceGroup({
  label,
  className = 'gap-3',
  children,
  ...rest
}: ChoiceGroupProps): React.JSX.Element {
  return (
    <View className="w-full gap-2">
      <AppText variant="label" accessibilityRole="header">
        {label}
      </AppText>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        className={`w-full ${className}`}
        {...rest}
      >
        {children}
      </View>
    </View>
  )
}

export type ChoiceVariant = 'card' | 'pill'

const SHAPES: Readonly<Record<ChoiceVariant, string>> = {
  card: 'gap-1 rounded-2xl px-4 py-3',
  // Equal widths in a flex-row group.
  pill: 'flex-1 items-center rounded-full px-3 py-2',
}

// Only colours differ between the states, so picking one shifts nothing.
const SELECTED =
  'border-accent bg-muted dark:border-accent-dark dark:bg-muted-dark'
const UNSELECTED = 'border-border dark:border-border-dark'

export interface ChoiceProps {
  readonly title: string
  /** A second line on a card; a pill has no room, so there it is only spoken. */
  readonly hint?: string
  /**
   * 'card' (the default), or 'pill': one compact line, for two short options
   * side by side in a `flex-row` ChoiceGroup.
   */
  readonly variant?: ChoiceVariant
  readonly selected: boolean
  readonly onSelect: () => void
  readonly disabled?: boolean
  /** Overrides the spoken name, e.g. to say a tier is locked. */
  readonly accessibilityLabel?: string
  readonly accessibilityHint?: string
  readonly className?: string
}

/**
 * One radio option; the picked one carries the accent ring. At least 44 pt
 * tall unless `className` sets a `min-h-*`, and as tall as its neighbours in a row.
 */
export function Choice({
  title,
  hint,
  variant = 'card',
  selected,
  onSelect,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  className = '',
}: ChoiceProps): React.JSX.Element {
  const pill = variant === 'pill'
  return (
    <Pressable
      accessibilityRole="radio"
      // Not accessibilityState, which React Native Web ignores. `disabled` sets its own state.
      aria-checked={selected}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint ?? (pill ? hint : undefined)}
      disabled={disabled}
      onPress={onSelect}
      className={`${minTarget(className)} justify-center self-stretch border-2 active:opacity-80 ${SHAPES[variant]} ${
        selected ? SELECTED : UNSELECTED
      } ${className}`}
    >
      {/* Only the title fades: the hint says why, so it must stay readable. */}
      <AppText
        variant="heading"
        className={`${pill ? 'text-center' : ''} ${disabled ? 'opacity-60' : ''}`}
      >
        {title}
      </AppText>
      {hint && !pill ? <AppText variant="muted">{hint}</AppText> : null}
    </Pressable>
  )
}
