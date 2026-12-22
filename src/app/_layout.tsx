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

import { useAppColorScheme } from '@/hooks/useAppColorScheme'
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

  return (
    <ThemeProvider value={dark ? DarkTheme : DefaultTheme}>
      <Stack screenOptions={{ headerShown: false }} />
      <StatusBar style={dark ? 'light' : 'dark'} />
    </ThemeProvider>
  )
}
