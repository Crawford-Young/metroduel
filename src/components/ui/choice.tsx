import { Pressable, View, type ViewProps } from 'react-native'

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
      <AppText variant="label">{label}</AppText>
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

export interface ChoiceProps {
  readonly title: string
  readonly hint?: string
  readonly selected: boolean
  readonly onSelect: () => void
  readonly disabled?: boolean
  /** Overrides the spoken name, e.g. to say a tier is locked. */
  readonly accessibilityLabel?: string
  readonly accessibilityHint?: string
  readonly className?: string
}

/** One radio option, drawn as a card; the picked one carries the accent ring. */
export function Choice({
  title,
  hint,
  selected,
  onSelect,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  className = '',
}: ChoiceProps): React.JSX.Element {
  const ring = selected
    ? 'border-2 border-accent bg-muted dark:border-accent-dark dark:bg-muted-dark'
    : 'border-2 border-border dark:border-border-dark'
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      disabled={disabled}
      onPress={onSelect}
      className={`gap-1 rounded-2xl px-4 py-3 active:opacity-80 ${ring} ${
        disabled ? 'opacity-40' : ''
      } ${className}`}
    >
      <AppText variant="heading">{title}</AppText>
      {hint ? <AppText variant="muted">{hint}</AppText> : null}
    </Pressable>
  )
}
