import { Text, View } from 'react-native'

import { useLargeText } from '@/hooks/useLargeText'

export interface BorderTagProps {
  readonly label: string
}

/**
 * A word set into the top border of an emerald-ringed card, so the ring's
 * colour is never the only sign. It takes no space of its own, until large text
 * outgrows the border and it becomes the card's first line. Put it in a card
 * that says the same to a screen reader.
 */
export function BorderTag({ label }: BorderTagProps): React.JSX.Element {
  const place = useLargeText()
    ? 'w-full'
    : 'absolute -top-2.5 left-3 bg-background px-1 dark:bg-background-dark'
  return (
    <View className={place}>
      <Text className="font-mono text-[10px] uppercase tracking-[1.5px] text-accent dark:text-accent-dark">
        {label}
      </Text>
    </View>
  )
}
