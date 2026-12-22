import { act, renderHook } from '@testing-library/react-native'
import { Platform } from 'react-native'

import { DEFAULT_SETTINGS, useMetaStore } from '@/hooks/useMetaStore'
import { useTapHaptic } from '@/hooks/useTapHaptic'

const mockImpact = jest.fn<Promise<void>, [string]>()

jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light' },
  impactAsync: (style: string) => mockImpact(style),
}))

beforeEach(() => {
  mockImpact.mockReset().mockResolvedValue(undefined)
  useMetaStore.setState({ settings: DEFAULT_SETTINGS })
})

async function setHaptics(haptics: boolean): Promise<void> {
  await act(async () => useMetaStore.getState().updateSettings({ haptics }))
}

describe('useTapHaptic', () => {
  it('fires one light impact per call', async () => {
    const { result } = await renderHook(() => useTapHaptic())

    result.current()
    result.current()

    expect(mockImpact.mock.calls).toEqual([['light'], ['light']])
  })

  it('follows the Haptics setting as it changes', async () => {
    const { result } = await renderHook(() => useTapHaptic())

    await setHaptics(false)
    result.current()
    expect(mockImpact).not.toHaveBeenCalled()

    await setHaptics(true)
    result.current()
    expect(mockImpact).toHaveBeenCalledTimes(1)
  })

  it('does nothing in a browser', async () => {
    const os = jest.replaceProperty(Platform, 'OS', 'web')
    const { result } = await renderHook(() => useTapHaptic())

    result.current()
    os.restore()

    expect(mockImpact).not.toHaveBeenCalled()
  })

  it('swallows a rejected impact', async () => {
    const { result } = await renderHook(() => useTapHaptic())
    // Made after the render, so it is never unhandled before the call.
    const rejected = Promise.reject(new Error('unavailable'))
    const handled = jest.spyOn(rejected, 'catch')
    mockImpact.mockReturnValue(rejected)

    expect(() => result.current()).not.toThrow()

    expect(handled).toHaveBeenCalledTimes(1)
  })
})
