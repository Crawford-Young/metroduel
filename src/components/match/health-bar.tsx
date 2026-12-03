import { View } from 'react-native'

import { AppText } from '@/components/ui/text'

const FULL_PERCENT = 100

export interface HealthBarProps {
  /** Whose health, for the accessible name. */
  readonly label: string
  readonly hp: number
  readonly maxHp: number
}

/** A filled bar and the HP left; announced as a progressbar from 0 to maxHp. */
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
    <View className="w-full flex-row items-center gap-2">
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`${label} health`}
        accessibilityValue={{ min: 0, max: maxHp, now: hp }}
        className="h-3 flex-1 overflow-hidden rounded-full bg-border dark:bg-border-dark"
      >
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
