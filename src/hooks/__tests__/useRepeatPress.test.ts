import { act, renderHook } from '@testing-library/react-native'

import { REPEAT_INTERVAL_MS, useRepeatPress } from '@/hooks/useRepeatPress'

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

describe('useRepeatPress', () => {
  it('runs the action once per press', async () => {
    const action = jest.fn()
    const { result } = await renderHook(() => useRepeatPress(action))

    await act(() => result.current.onPress())
    expect(action).toHaveBeenCalledTimes(1)
  })

  it('repeats the action while long-pressed and stops on release', async () => {
    const action = jest.fn()
    const { result } = await renderHook(() => useRepeatPress(action))

    await act(() => result.current.onLongPress())
    expect(action).toHaveBeenCalledTimes(1)
    jest.advanceTimersByTime(REPEAT_INTERVAL_MS * 3)
    expect(action).toHaveBeenCalledTimes(4)

    await act(() => result.current.onPressOut())
    jest.advanceTimersByTime(REPEAT_INTERVAL_MS * 3)
    expect(action).toHaveBeenCalledTimes(4)
  })

  it('repeats through the latest action', async () => {
    const first = jest.fn()
    const second = jest.fn()
    const { result, rerender } = await renderHook(
      ({ action }: { action: () => void }) => useRepeatPress(action),
      { initialProps: { action: first } },
    )

    await act(() => result.current.onLongPress())
    await rerender({ action: second })
    jest.advanceTimersByTime(REPEAT_INTERVAL_MS)

    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('does not stack repeats on a second long press', async () => {
    const action = jest.fn()
    const { result } = await renderHook(() => useRepeatPress(action))

    await act(() => {
      result.current.onLongPress()
      result.current.onLongPress()
    })
    jest.advanceTimersByTime(REPEAT_INTERVAL_MS)
    expect(action).toHaveBeenCalledTimes(3)
  })

  it('releasing without a long press is a no-op', async () => {
    const action = jest.fn()
    const { result } = await renderHook(() => useRepeatPress(action))

    await act(() => result.current.onPressOut())
    expect(action).not.toHaveBeenCalled()
  })

  it('stops repeating on unmount', async () => {
    const action = jest.fn()
    const { result, unmount } = await renderHook(() => useRepeatPress(action))

    await act(() => result.current.onLongPress())
    await unmount()
    jest.advanceTimersByTime(REPEAT_INTERVAL_MS * 3)
    expect(action).toHaveBeenCalledTimes(1)
  })
})
