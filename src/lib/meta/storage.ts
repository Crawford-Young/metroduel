import { createMMKV, type MMKV } from 'react-native-mmkv'
import type { StateStorage } from 'zustand/middleware'

export const META_STORAGE_ID = 'metroduel-meta'

function attempt(write: () => void): void {
  try {
    write()
  } catch {
    // Nothing here can free space.
  }
}

/**
 * Adapts an MMKV instance to zustand's persist storage interface. MMKV throws
 * when a write fails (a full phone); swallow it, so the game plays on from
 * memory. Every write saves the whole state, so the next one catches up.
 */
export function mmkvStateStorage(mmkv: MMKV): StateStorage {
  return {
    getItem: (name) => mmkv.getString(name) ?? null,
    setItem: (name, value) => attempt(() => mmkv.set(name, value)),
    removeItem: (name) => attempt(() => mmkv.remove(name)),
  }
}

export function createMetaStorage(): StateStorage {
  return mmkvStateStorage(createMMKV({ id: META_STORAGE_ID }))
}
