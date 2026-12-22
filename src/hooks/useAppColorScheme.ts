import { useColorScheme } from 'nativewind'
import { Appearance } from 'react-native'
import { systemColorScheme } from 'react-native-css-interop/dist/runtime/native/appearance-observables'

export type AppColorScheme = 'light' | 'dark'

// The app is dark-first, but NativeWind reads "no preference" as light. Its
// public setter would pin the scheme for good (Appearance.setColorScheme), so
// write the observable its `dark:` classes read instead; the next real
// preference overwrites it.
function defaultToDark(): void {
  const scheme = Appearance.getColorScheme()
  if (scheme !== 'light' && scheme !== 'dark') systemColorScheme.set('dark')
}

defaultToDark()
Appearance.addChangeListener(defaultToDark)

/**
 * The scheme the app is drawn in: the OS preference, or dark without one. Use
 * it for props that take a colour value; it always agrees with `dark:`
 * classes, because both read NativeWind's scheme.
 */
export function useAppColorScheme(): AppColorScheme {
  const { colorScheme } = useColorScheme()
  return colorScheme === 'light' ? 'light' : 'dark'
}
