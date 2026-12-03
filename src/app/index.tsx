import { Link } from 'expo-router'
import { View } from 'react-native'

import { Button } from '@/components/ui/button'
import { Screen } from '@/components/ui/screen'
import { AppText } from '@/components/ui/text'

const MENU_BUTTON = 'w-56 px-6 py-4'

/** The menu: Play, plus the player's record and the settings. */
export default function HomeScreen(): React.JSX.Element {
  return (
    <Screen>
      <View className="flex-1 items-center justify-center gap-12 px-6">
        <View className="items-center gap-2">
          <AppText variant="title" accessibilityRole="header">
            MetroDuel
          </AppText>
          <AppText variant="label">Tempo battles</AppText>
        </View>
        <View className="items-center gap-4">
          <Link href="/match" asChild>
            <Button label="Play" testID="menu-play" className={MENU_BUTTON} />
          </Link>
          <Link href="/stats" asChild>
            <Button
              label="Stats"
              testID="menu-stats"
              variant="outline"
              className={MENU_BUTTON}
            />
          </Link>
          <Link href="/settings" asChild>
            <Button
              label="Settings"
              testID="menu-settings"
              variant="outline"
              className={MENU_BUTTON}
            />
          </Link>
        </View>
      </View>
    </Screen>
  )
}
