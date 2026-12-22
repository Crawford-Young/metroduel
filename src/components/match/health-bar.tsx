import { View } from 'react-native'

import { AppText } from '@/components/ui/text'

const FULL_PERCENT = 100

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
  return (
    <View className="w-full flex-row items-center gap-2">
      <View className="h-3 flex-1 overflow-hidden rounded-full border border-border bg-muted dark:border-border-dark dark:bg-muted-dark">
        <View
          className="h-full rounded-full bg-accent dark:bg-accent-dark"
          style={{ width: `${percent}%` }}
        />
      </View>
      <AppText variant="heading" className="min-w-8 text-right tabular-nums">
        {`${hp}`}
      </AppText>
    </View>
  )
}
