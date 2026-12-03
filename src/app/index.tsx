import { Link } from 'expo-router'
import { View } from 'react-native'

import { Button } from '@/components/ui/button'
import { Screen } from '@/components/ui/screen'
import { AppText } from '@/components/ui/text'

/** Placeholder home: one way in. The full menu (stats, settings) is #25. */
export default function HomeScreen(): React.JSX.Element {
  return (
    <Screen>
      <View className="flex-1 items-center justify-center gap-10 px-6">
        <View className="items-center gap-2">
          <AppText variant="title">MetroDuel</AppText>
          <AppText variant="label">Tempo battles</AppText>
        </View>
        <Link href="/match" asChild>
          <Button label="Play" />
        </Link>
      </View>
    </Screen>
  )
}
