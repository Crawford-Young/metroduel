import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics'
import { useCallback } from 'react'
import { Platform } from 'react-native'

import { useMetaStore } from '@/hooks/useMetaStore'

/**
 * One light impact per call, while the Haptics setting is on. Never on web,
 * where expo-haptics would vibrate a phone's browser.
 */
export function useTapHaptic(): () => void {
  const on = useMetaStore((state) => state.settings.haptics)
  return useCallback(() => {
    if (!on || Platform.OS === 'web') return
    // Feedback only: a device without haptics loses nothing else.
    impactAsync(ImpactFeedbackStyle.Light).catch(() => {})
  }, [on])
}
