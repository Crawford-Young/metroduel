import { StyleSheet, Text, type TextProps } from 'react-native'

export type TextVariant =
  | 'title'
  | 'heading'
  | 'stat'
  | 'label'
  | 'body'
  | 'muted'
  | 'number'
  | 'display'

// Each variant pairs its light colour token with the dark one (see tailwind.config.js).
const VARIANTS: Readonly<Record<TextVariant, string>> = {
  title:
    'text-3xl font-semibold tracking-tight text-foreground dark:text-foreground-dark',
  heading: 'text-base font-semibold text-foreground dark:text-foreground-dark',
  stat: 'text-xl font-semibold text-foreground dark:text-foreground-dark',
  label:
    'font-mono text-[10px] uppercase tracking-[2.5px] text-muted-foreground dark:text-muted-foreground-dark',
  body: 'text-base text-foreground dark:text-foreground-dark',
  muted: 'text-sm text-muted-foreground dark:text-muted-foreground-dark',
  number: 'text-5xl font-bold text-foreground dark:text-foreground-dark',
  display:
    'text-7xl font-bold tracking-tight text-foreground dark:text-foreground-dark',
}

/** Digits of equal width, so a changing number doesn't jitter. */
const NUMERIC_VARIANTS: ReadonlySet<TextVariant> = new Set([
  'stat',
  'number',
  'display',
])

// A style, not the `tabular-nums` class: Tailwind writes that one as
// font-variant-numeric, which NativeWind drops on native.
export const TABULAR_NUMS = StyleSheet.create({
  digits: { fontVariant: ['tabular-nums'] },
}).digits

export interface AppTextProps extends TextProps {
  readonly variant?: TextVariant
  readonly className?: string
}

/** Text in one of the app's type styles; extra classes add layout, not colour. */
export function AppText({
  variant = 'body',
  className = '',
  style,
  ...rest
}: AppTextProps): React.JSX.Element {
  return (
    <Text
      className={`${VARIANTS[variant]} ${className}`}
      style={[NUMERIC_VARIANTS.has(variant) && TABULAR_NUMS, style]}
      {...rest}
    />
  )
}
