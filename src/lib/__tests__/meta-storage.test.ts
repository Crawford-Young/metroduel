import { createMMKV } from 'react-native-mmkv'

import {
  META_STORAGE_ID,
  createMetaStorage,
  mmkvStateStorage,
} from '@/lib/meta/storage'

// Wrap the real (Jest-mode, in-memory) createMMKV so calls can be asserted.
jest.mock('react-native-mmkv', () => {
  const actual =
    jest.requireActual<typeof import('react-native-mmkv')>('react-native-mmkv')
  return { ...actual, createMMKV: jest.fn(actual.createMMKV) }
})

describe('mmkvStateStorage', () => {
  it('round-trips, misses as null and removes', () => {
    const storage = mmkvStateStorage(createMMKV({ id: 'storage-test' }))
    expect(storage.getItem('k')).toBeNull()
    storage.setItem('k', 'v')
    expect(storage.getItem('k')).toBe('v')
    storage.removeItem('k')
    expect(storage.getItem('k')).toBeNull()
  })
})

describe('mmkvStateStorage on a full phone', () => {
  it('fails quietly, and saves again once there is room', () => {
    const mmkv = createMMKV({ id: 'full-phone-test' })
    const storage = mmkvStateStorage(mmkv)
    storage.setItem('k', 'old')
    const full = (): never => {
      throw new Error('Failed to set value for key')
    }
    const set = jest.spyOn(mmkv, 'set').mockImplementation(full)
    const remove = jest.spyOn(mmkv, 'remove').mockImplementation(full)
    expect(() => storage.setItem('k', 'new')).not.toThrow()
    expect(() => storage.removeItem('k')).not.toThrow()
    expect(storage.getItem('k')).toBe('old')

    set.mockRestore()
    remove.mockRestore()
    storage.setItem('k', 'new')
    expect(storage.getItem('k')).toBe('new')
  })
})

describe('createMetaStorage', () => {
  it('opens the meta MMKV instance and reads back what it writes', () => {
    const storage = createMetaStorage()
    expect(createMMKV).toHaveBeenLastCalledWith({ id: META_STORAGE_ID })
    storage.setItem('probe', 'x')
    expect(storage.getItem('probe')).toBe('x')
  })
})
