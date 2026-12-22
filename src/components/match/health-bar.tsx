import { View } from 'react-native'

import { AppText, TABULAR_NUMS } from '@/components/ui/text'

const FULL_PERCENT = 100

/** Below this share of the starting HP the bar turns red. */
const LOW_HEALTH = 0.3

export interface HealthBarProps {
  readonly hp: number
  readonly maxHp: number
}

/**
 * A filled bar and the HP left. Visual only: the HUD's player card carries
 * the progressbar role and value for assistive tech.
 */
export function HealthBar({ hp, maxHp }: HealthBarProps): React.JSX.Element {
  const percent = Math.max(
    0,
    Math.min(FULL_PERCENT, (hp / maxHp) * FULL_PERCENT),
  )
  const fill =
    hp / maxHp < LOW_HEALTH
      ? 'bg-danger dark:bg-danger-dark'
      : 'bg-accent dark:bg-accent-dark'
  return (
    <View className="w-full flex-row items-center gap-2">
      <View className="h-3 flex-1 overflow-hidden rounded-full border border-border bg-muted dark:border-border-dark dark:bg-muted-dark">
        <View
          testID="health-fill"
          className={`h-full rounded-full ${fill}`}
          style={{ width: `${percent}%` }}
        />
      </View>
      <AppText
        variant="heading"
        className="min-w-8 text-right"
        style={TABULAR_NUMS}
      >
        {`${hp}`}
      </AppText>
    </View>
  )
}
