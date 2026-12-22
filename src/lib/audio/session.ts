import { AudioManager, type IOSSystemOptions } from 'react-native-audio-api'

/**
 * iOS audio-session policy for MetroDuel's clicks (owner's call: option A).
 *
 * 'playback' with no options: clicks play even with the silent switch on,
 * and other apps' audio pauses while clicks can play. The session is
 * deactivated when its last holder releases it, and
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

/*
 * The AVAudioSession is process-global, so it has one owner: this module.
 * Each click player holds a claim while it has an audio context open; the
 * first claim applies the policy and the last release deactivates the
 * session. Closing a context never deactivates it (react-native-audio-api
 * 1.0.2), so without the last release other apps would stay paused.
 */
let holders = 0

/*
 * The deactivation still running natively, if any. react-native-audio-api
 * 1.0.2 runs it on a concurrent queue and pauses the shared engine when it
 * completes, so audio started meanwhile would go mute. Its promise settles
 * after that pause. Activating again would not help: it runs on the same
 * concurrent queue, in no fixed order, and does not restart a paused engine.
 */
let deactivation: Promise<void> | null = null

/** Claim the click session. Call before opening an audio context. */
export function acquireClickSession(): void {
  if (holders === 0) AudioManager.setSystemOptions({ ios: CLICK_AUDIO_SESSION })
  holders += 1
}

/**
 * Run `start` as soon as audio may start: now, or once a pending deactivation
 * has finished. Hold a claim first, so no new deactivation can begin while
 * `start` waits, and start audio only through here.
 */
export function whenClickSessionReady(start: () => void): void {
  if (deactivation) void deactivation.then(start)
  else start()
}

/** Drop a claim; the last one out deactivates the session. */
export function releaseClickSession(): void {
  if (holders === 0) return
  holders -= 1
  // Nothing starts while a deactivation is pending, so that one also covers a
  // claim that came and went meanwhile.
  if (holders > 0 || deactivation) return
  // A failed deactivation only leaves other apps paused; nothing here can
  // do better, so swallow it.
  const pending = AudioManager.setAudioSessionActivity(false)
    .catch(() => undefined)
    .then(() => {
      // Only a test's reset can have replaced it by now.
      if (deactivation === pending) deactivation = null
    })
  deactivation = pending
}

/** Test-only: forget every claim, so one test's leak can't fail the next. */
export function resetClickSessionForTests(): void {
  holders = 0
  deactivation = null
}
