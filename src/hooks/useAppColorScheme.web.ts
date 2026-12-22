import { useSyncExternalStore } from 'react'
import { Appearance } from 'react-native'

import type { AppColorScheme } from './useAppColorScheme'

function subscribe(onChange: () => void): () => void {
  // A listener of its own: react-native-web tracks listeners by identity.
  const subscription = Appearance.addChangeListener(() => onChange())
  return () => subscription.remove()
}

const browserScheme = (): AppColorScheme =>
  Appearance.getColorScheme() === 'light' ? 'light' : 'dark'

// The static export has no browser to ask. Hydration starts from the same
// answer, so React then corrects inline colours instead of keeping stale ones.
const staticScheme = (): AppColorScheme => 'dark'

/**
 * Web: the browser's prefers-color-scheme, which `dark:` classes compile to.
 * Browsers report "no preference" as light, so it can't be told apart here.
 */
export function useAppColorScheme(): AppColorScheme {
  return useSyncExternalStore(subscribe, browserScheme, staticScheme)
}
