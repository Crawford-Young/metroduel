import { useEffect } from 'react'
import { AccessibilityInfo, Platform } from 'react-native'

/**
 * Has VoiceOver speak `message` when it changes; null says nothing. It queues
 * behind current speech, because a screen change moves the focus and would cut
 * it off. iOS only: give the text an accessibilityLiveRegion for Android.
 */
export function useAnnouncement(message: string | null): void {
  useEffect(() => {
    if (message === null || Platform.OS !== 'ios') return
    AccessibilityInfo.announceForAccessibilityWithOptions(message, {
      queue: true,
    })
  }, [message])
}
