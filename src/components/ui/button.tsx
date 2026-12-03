import { Pressable, Text, type PressableProps } from 'react-native'

export type ButtonVariant = 'primary' | 'outline' | 'danger'

const CONTAINER: Readonly<Record<ButtonVariant, string>> = {
  primary: 'bg-accent dark:bg-accent-dark',
  outline:
    'border border-border bg-background dark:border-border-dark dark:bg-background-dark',
  danger: 'bg-danger dark:bg-danger-dark',
}

const LABEL: Readonly<Record<ButtonVariant, string>> = {
  primary: 'text-background dark:text-background-dark',
  outline: 'text-foreground dark:text-foreground-dark',
  danger: 'text-background dark:text-background-dark',
}

export interface ButtonProps extends Omit<PressableProps, 'children'> {
  readonly label: string
  readonly variant?: ButtonVariant
  /** Layout classes for the pressable (size, width); colours come from the variant. */
  readonly className?: string
  /**
   * Fade the button while disabled (the default). Pass false for a short
   * arming delay, where a fade would flash on every screen change; it still
   * reports disabled to assistive tech.
   */
  readonly dimmed?: boolean
}

/** Rounded-full action button with a mono uppercase label, as in the web duel. */
export function Button({
  label,
  variant = 'primary',
  className = 'min-w-40 px-6 py-4',
  disabled,
  dimmed = Boolean(disabled),
  ...rest
}: ButtonProps): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      className={`items-center justify-center rounded-full active:opacity-80 ${CONTAINER[variant]} ${
        disabled && dimmed ? 'opacity-40' : ''
      } ${className}`}
      {...rest}
    >
      <Text
        className={`font-mono text-xs font-semibold uppercase tracking-[1.5px] ${LABEL[variant]}`}
      >
        {label}
      </Text>
    </Pressable>
  )
}
