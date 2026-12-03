import type { IOSSystemOptions } from 'react-native-audio-api'

/**
 * iOS audio-session policy for MetroDuel's clicks. The owner can overturn it.
 *
 * 'playback' with no options (the library's default, made explicit here):
 * clicks play even with the silent switch on, and other apps' audio pauses
 * while a context is open. A listening game needs the tempo heard clearly.
 * To keep the player's music under the clicks instead, add
 * options: ['mixWithOthers'].
 */
export const CLICK_AUDIO_SESSION: IOSSystemOptions = {
  category: 'playback',
  options: [],
}
