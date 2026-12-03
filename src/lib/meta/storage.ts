import { createMMKV, type MMKV } from 'react-native-mmkv'
import type { StateStorage } from 'zustand/middleware'

export const META_STORAGE_ID = 'metroduel-meta'

/** Adapts an MMKV instance to zustand's persist storage interface. */
export function mmkvStateStorage(mmkv: MMKV): StateStorage {
  return {
    getItem: (name) => mmkv.getString(name) ?? null,
    setItem: (name, value) => mmkv.set(name, value),
    removeItem: (name) => {
      mmkv.remove(name)
    },
  }
}

export function createMetaStorage(): StateStorage {
  return mmkvStateStorage(createMMKV({ id: META_STORAGE_ID }))
}
