/**
 * A controllable stand-in for React Native's Appearance module (Jest has no
 * native one). Use it from a test file with:
 *
 *   jest.mock('react-native/Libraries/Utilities/Appearance', () =>
 *     jest.requireActual('@/test-support/appearance'),
 *   )
 */
import { AppState } from 'react-native'

type Scheme = 'light' | 'dark' | 'unspecified' | null
type Listener = (preferences: { colorScheme: Scheme }) => void

let scheme: Scheme = null
const listeners = new Set<Listener>()

export const getColorScheme = (): Scheme => scheme

export function addChangeListener(listener: Listener): { remove: () => void } {
  listeners.add(listener)
  return { remove: () => listeners.delete(listener) }
}

/** The OS reports a new preference; null is "none". */
export function reportScheme(next: Scheme): void {
  // NativeWind ignores changes that arrive in the background.
  AppState.currentState = 'active'
  scheme = next
  for (const listener of [...listeners]) listener({ colorScheme: next })
}
