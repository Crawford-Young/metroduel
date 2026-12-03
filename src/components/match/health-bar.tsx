import { View } from 'react-native'

import { AppText } from '@/components/ui/text'

const FULL_PERCENT = 100

export interface HealthBarProps {
  readonly label: string
  readonly hp: number
  readonly maxHp: number
}

/** Name, HP and a filled bar; announced as a progressbar from 0 to maxHp. */
export function HealthBar({
  label,
  hp,
  maxHp,
}: HealthBarProps): React.JSX.Element {
  const percent = Math.max(
    0,
    Math.min(FULL_PERCENT, (hp / maxHp) * FULL_PERCENT),
  )
  return (
    <View className="w-full flex-1 gap-1.5">
      <View className="flex-row items-baseline justify-between gap-2">
        <AppText variant="heading" numberOfLines={1} className="shrink">
          {label}
        </AppText>
        <AppText variant="stat">{`${hp}`}</AppText>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`${label} health`}
        accessibilityValue={{ min: 0, max: maxHp, now: hp }}
        className="h-3 w-full overflow-hidden rounded-full bg-muted dark:bg-muted-dark"
      >
        <View
          className="h-full rounded-full bg-accent dark:bg-accent-dark"
          style={{ width: `${percent}%` }}
        />
      </View>
    </View>
  )
}
