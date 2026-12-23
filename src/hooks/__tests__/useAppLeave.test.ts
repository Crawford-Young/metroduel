import { renderHook } from '@testing-library/react-native'
import { AppState, type AppStateStatus } from 'react-native'

import { useAppLeave } from '@/hooks/useAppLeave'

afterEach(() => jest.restoreAllMocks())

describe('useAppLeave', () => {
  it('calls back on leaving, not on returning, and stops on unmount', async () => {
    const listeners = new Set<(state: AppStateStatus) => void>()
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_type, listener) => {
        listeners.add(listener)
        return { remove: () => void listeners.delete(listener) }
      })
    const go = (state: AppStateStatus): void =>
      listeners.forEach((listener) => listener(state))
    const onLeave = jest.fn()
    const { unmount } = await renderHook(() => useAppLeave(onLeave))

    go('active')
    expect(onLeave).not.toHaveBeenCalled()
    go('inactive')
    expect(onLeave).toHaveBeenCalledTimes(1)

    await unmount()
    expect(listeners.size).toBe(0)
  })
})
