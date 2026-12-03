import '@/global.css'

import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { useColorScheme } from 'react-native'

import { appAds } from '@/lib/ads/app-ads'

export default function RootLayout(): React.JSX.Element {
  // Dark-first: anything but an explicit light preference gets the dark theme.
  const dark = useColorScheme() !== 'light'

  // Consent flow + SDK start, once per launch. A no-op with ads off; never
  // throws (every SDK failure degrades to "no ads").
  useEffect(() => {
    void appAds.start()
  }, [])

  return (
    <ThemeProvider value={dark ? DarkTheme : DefaultTheme}>
      <Stack screenOptions={{ headerShown: false }} />
      <StatusBar style="auto" />
    </ThemeProvider>
  )
}
