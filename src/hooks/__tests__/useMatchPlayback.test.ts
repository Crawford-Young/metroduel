import { act, renderHook } from '@testing-library/react-native'
import { AudioContext } from 'react-native-audio-api'

import { useMatchPlayback } from '@/hooks/useMatchPlayback'
import { DEFAULT_SETTINGS, useMetaStore } from '@/hooks/useMetaStore'

// The native click is out of scope here: a context that schedules nothing.
jest.mock('react-native-audio-api', () => ({
  AudioContext: jest.fn(),
  AudioManager: {
    setSystemOptions: jest.fn(),
    setAudioSessionActivity: jest.fn().mockResolvedValue(undefined),
  },
}))
jest.mock('@/lib/audio/click', () => ({ scheduleClick: jest.fn() }))

beforeEach(() => {
  jest.mocked(AudioContext).mockImplementation(function () {
    return {
      state: 'running',
      currentTime: 0,
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as AudioContext
  })
})
afterEach(() => {
  jest.mocked(AudioContext).mockReset()
  useMetaStore.setState({ settings: DEFAULT_SETTINGS })
})

describe('useMatchPlayback', () => {
  it('plays the native click while the Sound setting is on', async () => {
    const { result } = await renderHook(() => useMatchPlayback())

    result.current.play(120, 8)

    expect(AudioContext).toHaveBeenCalledTimes(1)
  })

  it('never opens audio while the Sound setting is off', async () => {
    const { result } = await renderHook(() => useMatchPlayback())
    await act(() => useMetaStore.getState().updateSettings({ sound: false }))

    result.current.play(120, 8)

    expect(AudioContext).not.toHaveBeenCalled()
  })
})
