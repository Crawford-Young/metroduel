import { useEffect } from 'react'
import { AppState } from 'react-native'

/** Calls `onLeave` when the app stops being active, even just under a call. */
export function useAppLeave(onLeave: () => void): void {
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') onLeave()
    })
    return () => subscription.remove()
  }, [onLeave])
}
