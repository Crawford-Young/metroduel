import { act, renderHook } from '@testing-library/react-native'
import { AccessibilityInfo } from 'react-native'

import { useReduceMotion } from '@/hooks/useReduceMotion'

type Listener = (on: boolean) => void

const listeners = new Set<Listener>()
const enabled = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled')

beforeEach(() => {
  listeners.clear()
  jest
    .spyOn(AccessibilityInfo, 'addEventListener')
    .mockImplementation((_event, listener) => {
      const onChange = listener as unknown as Listener
      listeners.add(onChange)
      return {
        remove: () => listeners.delete(onChange),
      } as unknown as ReturnType<typeof AccessibilityInfo.addEventListener>
    })
})
afterAll(() => jest.restoreAllMocks())

describe('useReduceMotion', () => {
  it('holds motion back until the OS has answered', async () => {
    let answer: (on: boolean) => void = () => undefined
    enabled.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { result } = await renderHook(() => useReduceMotion())
    expect(result.current).toBe(true)

    await act(async () => answer(false))
    expect(result.current).toBe(false)
  })

  it('stays still when Reduce Motion is on', async () => {
    enabled.mockResolvedValue(true)
    const { result } = await renderHook(() => useReduceMotion())
    expect(result.current).toBe(true)
  })

  it('stays still when the OS cannot say', async () => {
    enabled.mockRejectedValue(new Error('no native module'))
    const { result } = await renderHook(() => useReduceMotion())
    expect(result.current).toBe(true)
  })

  it('follows a change made while the screen is up', async () => {
    enabled.mockResolvedValue(false)
    const { result } = await renderHook(() => useReduceMotion())
    await act(() => listeners.forEach((listener) => listener(true)))
    expect(result.current).toBe(true)
  })

  it('keeps a change over an older answer that arrives late', async () => {
    let answer: (on: boolean) => void = () => undefined
    enabled.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { result } = await renderHook(() => useReduceMotion())
    await act(() => listeners.forEach((listener) => listener(true)))
    await act(async () => answer(false))
    expect(result.current).toBe(true)
  })

  it('stops listening on unmount, and ignores a late answer', async () => {
    let answer: (on: boolean) => void = () => undefined
    enabled.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { result, unmount } = await renderHook(() => useReduceMotion())
    expect(listeners.size).toBe(1)

    await unmount()
    await act(async () => answer(false))
    expect(listeners.size).toBe(0)
    expect(result.current).toBe(true)
  })
})
