import { Text } from 'react-native'

export interface MultiplierBadgeProps {
  readonly multiplier: number
}

/**
 * The damage multiplier; accented once a win streak has lifted it above ×1.
 * Visual only: the HUD card reads it out as "multiplier times N".
 */
export function MultiplierBadge({
  multiplier,
}: MultiplierBadgeProps): React.JSX.Element {
  const colour =
    multiplier > 1
      ? 'text-accent dark:text-accent-dark'
      : 'text-muted-foreground dark:text-muted-foreground-dark'
  return (
    <Text
      className={`font-mono text-base font-semibold tabular-nums ${colour}`}
    >
      {`×${multiplier}`}
    </Text>
  )
}
