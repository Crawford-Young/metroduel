import { AudioManager } from 'react-native-audio-api'
import {
  CLICK_AUDIO_SESSION,
  acquireClickSession,
  releaseClickSession,
} from '@/lib/audio/session'

jest.mock('react-native-audio-api', () => ({
  AudioManager: {
    setSystemOptions: jest.fn(),
    setAudioSessionActivity: jest.fn().mockResolvedValue(undefined),
  },
}))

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
})
