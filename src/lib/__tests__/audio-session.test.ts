import { AudioManager } from 'react-native-audio-api'
import {
  CLICK_AUDIO_SESSION,
  acquireClickSession,
  releaseClickSession,
  resetClickSessionForTests,
  whenClickSessionReady,
} from '@/lib/audio/session'

jest.mock('react-native-audio-api', () => ({
  AudioManager: {
    setSystemOptions: jest.fn(),
    setAudioSessionActivity: jest.fn().mockResolvedValue(undefined),
  },
}))

// The owner's state is module-scope: without this, one leaked claim would fail
// every later test.
beforeEach(() => resetClickSessionForTests())
afterEach(() => {
  jest.mocked(AudioManager.setSystemOptions).mockClear()
  jest.mocked(AudioManager.setAudioSessionActivity).mockClear()
})

describe('CLICK_AUDIO_SESSION', () => {
  it('is the chosen policy: audible with the silent switch, exclusive while clicking', () => {
    expect(CLICK_AUDIO_SESSION.category).toBe('playback')
    expect(CLICK_AUDIO_SESSION.options ?? []).not.toContain('mixWithOthers')
  })

  it('spells out every key the iOS bridge would otherwise turn into nil', () => {
    expect(CLICK_AUDIO_SESSION.mode).toBe('default')
    expect(CLICK_AUDIO_SESSION.options).toEqual([])
  })

  it('lets the paused app resume when the session ends', () => {
    expect(CLICK_AUDIO_SESSION.notifyOthersOnDeactivation).toBe(true)
  })
})

describe('click session ownership', () => {
  it('applies the click policy when the first holder acquires', () => {
    acquireClickSession()
    expect(AudioManager.setSystemOptions).toHaveBeenCalledTimes(1)
    expect(AudioManager.setSystemOptions).toHaveBeenCalledWith({
      ios: CLICK_AUDIO_SESSION,
    })
    releaseClickSession()
  })

  it('leaves the policy alone while the session is already held', () => {
    acquireClickSession()
    acquireClickSession()
    expect(AudioManager.setSystemOptions).toHaveBeenCalledTimes(1)
    releaseClickSession()
    releaseClickSession()
  })

  it('deactivates the session only when the last holder releases', () => {
    acquireClickSession()
    acquireClickSession()
    releaseClickSession()
    expect(AudioManager.setAudioSessionActivity).not.toHaveBeenCalled()
    releaseClickSession()
    expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledTimes(1)
    expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledWith(false)
  })

  it('re-applies the policy for a holder that arrives after a full release', () => {
    acquireClickSession()
    releaseClickSession()
    acquireClickSession()
    expect(AudioManager.setSystemOptions).toHaveBeenCalledTimes(2)
    releaseClickSession()
  })

  it('swallows a failed deactivation', async () => {
    jest
      .mocked(AudioManager.setAudioSessionActivity)
      .mockRejectedValueOnce(new Error('session busy'))
    acquireClickSession()
    releaseClickSession()
    // An unhandled rejection would fail the run; let it settle.
    await Promise.resolve()
    expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledTimes(1)
  })

  it('ignores a release with no holder, so the count never goes negative', () => {
    releaseClickSession()
    expect(AudioManager.setAudioSessionActivity).not.toHaveBeenCalled()
    acquireClickSession()
    expect(AudioManager.setSystemOptions).toHaveBeenCalledTimes(1)
    releaseClickSession()
    expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledTimes(1)
  })

  it('forgets a leaked claim when a test resets it', () => {
    acquireClickSession()
    resetClickSessionForTests()
    acquireClickSession()
    expect(AudioManager.setSystemOptions).toHaveBeenCalledTimes(2)
    releaseClickSession()
    expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledTimes(1)
  })
})

// #49: react-native-audio-api 1.0.2 pauses the shared engine when a
// deactivation completes, so nothing may start while one is pending.
describe('whenClickSessionReady', () => {
  /** Holds the next deactivation open until the test settles it. */
  function holdDeactivation(): {
    resolve: () => void
    reject: (error: Error) => void
  } {
    let resolve: () => void = () => undefined
    let reject: (error: Error) => void = () => undefined
    jest.mocked(AudioManager.setAudioSessionActivity).mockReturnValueOnce(
      new Promise<void>((res, rej) => {
        resolve = res
        reject = rej
      }),
    )
    return { resolve: () => resolve(), reject: (error) => reject(error) }
  }

  /** Lets every already-settled promise run its reactions. */
  const flush = (): Promise<void> =>
    new Promise((resolve) => setImmediate(resolve))

  it('starts synchronously when no deactivation is pending', () => {
    const start = jest.fn()
    acquireClickSession()
    whenClickSessionReady(start)
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('holds a fresh claim back until the pending deactivation finishes', async () => {
    const deactivation = holdDeactivation()
    const start = jest.fn()
    acquireClickSession()
    releaseClickSession()
    acquireClickSession()
    whenClickSessionReady(start)
    await flush()
    expect(start).not.toHaveBeenCalled()

    deactivation.resolve()
    await flush()
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('starts after a deactivation that failed, too', async () => {
    const deactivation = holdDeactivation()
    const start = jest.fn()
    acquireClickSession()
    releaseClickSession()
    acquireClickSession()
    whenClickSessionReady(start)

    deactivation.reject(new Error('session busy'))
    await flush()
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('is synchronous again once the deactivation has finished', async () => {
    acquireClickSession()
    releaseClickSession()
    await flush()
    const start = jest.fn()
    acquireClickSession()
    whenClickSessionReady(start)
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('keeps one deactivation in flight when a claim comes and goes meanwhile', async () => {
    const deactivation = holdDeactivation()
    const start = jest.fn()
    acquireClickSession()
    releaseClickSession()
    acquireClickSession()
    releaseClickSession()
    // The brief claim never started audio, so the pending call covers it. A
    // second one could outlive the first and pause the next claim.
    expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledTimes(1)

    acquireClickSession()
    whenClickSessionReady(start)
    deactivation.resolve()
    await flush()
    expect(start).toHaveBeenCalledTimes(1)

    // The surviving claim is still counted: its release deactivates again.
    expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledTimes(1)
    releaseClickSession()
    expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledTimes(2)
  })

  it('does not let a deactivation from before a reset end a newer wait', async () => {
    const old = holdDeactivation()
    acquireClickSession()
    releaseClickSession()
    resetClickSessionForTests()
    const newer = holdDeactivation()
    acquireClickSession()
    releaseClickSession()
    const start = jest.fn()

    old.resolve()
    await flush()
    whenClickSessionReady(start)
    expect(start).not.toHaveBeenCalled()

    newer.resolve()
    await flush()
    expect(start).toHaveBeenCalledTimes(1)
  })
})
