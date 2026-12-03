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

describe('createMetaStorage', () => {
  it('opens the meta MMKV instance and reads back what it writes', () => {
    const storage = createMetaStorage()
    expect(createMMKV).toHaveBeenLastCalledWith({ id: META_STORAGE_ID })
    storage.setItem('probe', 'x')
    expect(storage.getItem('probe')).toBe('x')
  })
})
