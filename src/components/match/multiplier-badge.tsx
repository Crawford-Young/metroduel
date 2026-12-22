import { Text } from 'react-native'

import { TABULAR_NUMS } from '@/components/ui/text'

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
      className={`font-mono text-base font-semibold ${colour}`}
      style={TABULAR_NUMS}
    >
      {`×${multiplier}`}
    </Text>
  )
}
