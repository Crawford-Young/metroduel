import '@/global.css'

import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  usePathname,
} from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useRef } from 'react'
import { View } from 'react-native'

import { ClickChoices } from '@/components/audio/click-choices'
import { useAppColorScheme } from '@/hooks/useAppColorScheme'
import { useMatchPlayback } from '@/hooks/useMatchPlayback'
import { appAds } from '@/lib/ads/app-ads'

export default function RootLayout(): React.JSX.Element {
  const dark = useAppColorScheme() === 'dark'

  const onMenu = usePathname() === '/'
  const launched = useRef(false)

  // Consent flow + SDK start at launch, whatever the first route, then again on
  // each return to the menu: a no-op unless the last try failed (say, offline),
  // and the place a late consent form is least likely to interrupt anything.
  // Also a no-op with ads off; never throws (every SDK failure degrades to
  // "no ads").
  useEffect(() => {
    if (launched.current && !onMenu) return
    launched.current = true
    void appAds.start()
  }, [onMenu])

  const stack = <Stack screenOptions={{ headerShown: false }} />

  return (
    <ThemeProvider value={dark ? DarkTheme : DefaultTheme}>
      {/* `pnpm build:clicks` only: a row for trying the click voices. */}
      {process.env.EXPO_PUBLIC_CLICK_CHOICES === '1' ? (
        <View className="flex-1 bg-background dark:bg-background-dark">
          <ClickChoices useTempoPlaybackImpl={useMatchPlayback} />
          <View className="flex-1">{stack}</View>
        </View>
      ) : (
        stack
      )}
      <StatusBar style={dark ? 'light' : 'dark'} />
    </ThemeProvider>
  )
}
