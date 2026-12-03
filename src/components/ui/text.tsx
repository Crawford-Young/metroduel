import { Text, type TextProps } from 'react-native'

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
  stat: 'text-xl font-semibold tabular-nums text-foreground dark:text-foreground-dark',
  label:
    'font-mono text-[10px] uppercase tracking-[2.5px] text-muted-foreground dark:text-muted-foreground-dark',
  body: 'text-base text-foreground dark:text-foreground-dark',
  muted: 'text-sm text-muted-foreground dark:text-muted-foreground-dark',
  number:
    'text-5xl font-bold tabular-nums text-foreground dark:text-foreground-dark',
  display:
    'text-7xl font-bold tabular-nums tracking-tight text-foreground dark:text-foreground-dark',
}

export interface AppTextProps extends TextProps {
  readonly variant?: TextVariant
  readonly className?: string
}

/** Text in one of the app's type styles; extra classes add layout, not colour. */
export function AppText({
  variant = 'body',
  className = '',
  ...rest
}: AppTextProps): React.JSX.Element {
  return <Text className={`${VARIANTS[variant]} ${className}`} {...rest} />
}
