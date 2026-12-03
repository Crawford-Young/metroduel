import type { IOSSystemOptions } from 'react-native-audio-api'

/**
 * iOS audio-session policy for MetroDuel's clicks (owner's call: option A).
 *
 * 'playback' with no options: clicks play even with the silent switch on,
 * and other apps' audio pauses while clicks can play. useTempoPlayback
 * deactivates the session when its context closes, and
 * notifyOthersOnDeactivation lets the paused app resume. To keep the
 * player's music under the clicks instead, add options: ['mixWithOthers'].
 *
 * Every key is explicit. react-native-audio-api 1.0.2 on iOS maps a missing
 * mode or category to nil rather than to its default.
 */
export const CLICK_AUDIO_SESSION: IOSSystemOptions = {
  category: 'playback',
  mode: 'default',
  options: [],
  notifyOthersOnDeactivation: true,
}
