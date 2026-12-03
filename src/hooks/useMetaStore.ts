import { create, type Mutate, type StoreApi, type UseBoundStore } from 'zustand'
import {
  createJSONStorage,
  persist,
  type StateStorage,
} from 'zustand/middleware'

import { createMetaStorage } from '@/lib/meta/storage'
import {
  emptyStats,
  recordMatch,
  type MatchRecord,
  type MetaStats,
} from '@/lib/meta/stats'

/** Bump when the persisted shape changes, and add a migrate step for the old version. */
export const META_SCHEMA_VERSION = 1
export const META_STORE_KEY = 'meta'

export interface MetaSettings {
  readonly sound: boolean
  readonly haptics: boolean
}

export const DEFAULT_SETTINGS: MetaSettings = { sound: true, haptics: true }

export interface MetaState {
  readonly stats: MetaStats
  readonly settings: MetaSettings
  readonly recordMatch: (match: MatchRecord) => void
  readonly updateSettings: (patch: Partial<MetaSettings>) => void
  readonly resetStats: () => void
}

export type MetaStore = UseBoundStore<
  Mutate<StoreApi<MetaState>, [['zustand/persist', unknown]]>
>

export function createMetaStore(storage: StateStorage): MetaStore {
  return create<MetaState>()(
    persist(
      (set) => ({
        stats: emptyStats(),
        settings: DEFAULT_SETTINGS,
        recordMatch: (match) =>
          set((state) => ({ stats: recordMatch(state.stats, match) })),
        updateSettings: (patch) =>
          set((state) => ({ settings: { ...state.settings, ...patch } })),
        resetStats: () => set({ stats: emptyStats() }),
      }),
      {
        name: META_STORE_KEY,
        version: META_SCHEMA_VERSION,
        storage: createJSONStorage(() => storage),
        partialize: (state) => ({
          stats: state.stats,
          settings: state.settings,
        }),
      },
    ),
  )
}

export const useMetaStore: MetaStore = createMetaStore(createMetaStorage())
