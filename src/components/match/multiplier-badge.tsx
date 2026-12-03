import { Text } from 'react-native'

export interface MultiplierBadgeProps {
  /** Whose multiplier, for the accessible name. */
  readonly player: string
  readonly multiplier: number
}

/** The damage multiplier; accented once a win streak has lifted it above ×1. */
export function MultiplierBadge({
  player,
  multiplier,
}: MultiplierBadgeProps): React.JSX.Element {
  const colour =
    multiplier > 1
      ? 'text-accent dark:text-accent-dark'
      : 'text-muted-foreground dark:text-muted-foreground-dark'
  return (
    <Text
      accessibilityLabel={`${player} multiplier ×${multiplier}`}
      className={`font-mono text-base font-semibold tabular-nums ${colour}`}
    >
      {`×${multiplier}`}
    </Text>
  )
}
