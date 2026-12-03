import { act, renderHook } from '@testing-library/react-native'

import { ARMING_DELAY_MS, useArmed } from '@/hooks/useArmed'

beforeEach(() => jest.useFakeTimers())
afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('useArmed', () => {
  it('waits a short beat: long enough to swallow a stray tap', () => {
    expect(ARMING_DELAY_MS).toBeGreaterThanOrEqual(300)
    expect(ARMING_DELAY_MS).toBeLessThanOrEqual(600)
  })

  it('is disarmed when it mounts and arms after the delay', async () => {
    const { result } = await renderHook(() => useArmed())
    expect(result.current).toBe(false)

    await act(() => jest.advanceTimersByTime(ARMING_DELAY_MS - 1))
    expect(result.current).toBe(false)

    await act(() => jest.advanceTimersByTime(1))
    expect(result.current).toBe(true)
  })

  it('takes a custom delay', async () => {
    const { result } = await renderHook(() => useArmed(50))
    await act(() => jest.advanceTimersByTime(50))
    expect(result.current).toBe(true)
  })

  it('drops its timer when it unmounts', async () => {
    const setSpy = jest.spyOn(globalThis, 'setTimeout')
    const clearSpy = jest.spyOn(globalThis, 'clearTimeout')
    const { unmount } = await renderHook(() => useArmed())
    const call = setSpy.mock.calls.findIndex(([, ms]) => ms === ARMING_DELAY_MS)
    const timer = setSpy.mock.results[call].value

    await unmount()
    expect(clearSpy).toHaveBeenCalledWith(timer)
  })
})
