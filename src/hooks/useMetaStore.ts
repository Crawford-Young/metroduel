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

/**
 * Drops entries whose value is undefined. Partial<> still types
 * `{ sound: undefined }` as valid, and spreading it would clear the setting
 * for the session while a relaunch restores it (#33).
 */
function definedSettings(patch: Partial<MetaSettings>): Partial<MetaSettings> {
  return Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined),
  )
}

export interface MetaState {
  readonly stats: MetaStats
  readonly settings: MetaSettings
  readonly recordMatch: (match: MatchRecord) => void
  readonly updateSettings: (patch: Partial<MetaSettings>) => void
  readonly resetStats: () => void
}

export type PersistedMeta = Pick<MetaState, 'stats' | 'settings'>

export type MetaStore = UseBoundStore<
  Mutate<StoreApi<MetaState>, [['zustand/persist', PersistedMeta]]>
>

/**
 * Lays persisted data over today's defaults one level deep, so a settings key
 * or AI tier added in a later release gets its default instead of vanishing,
 * and a partial or malformed blob can't leave stats.tiers undefined.
 */
export function mergePersisted(
  persisted: unknown,
  current: MetaState,
): MetaState {
  const saved = (persisted ?? {}) as Partial<PersistedMeta>
  const savedStats = saved.stats ?? current.stats
  return {
    ...current,
    settings: { ...current.settings, ...saved.settings },
    stats: {
      ...current.stats,
      ...savedStats,
      tiers: { ...current.stats.tiers, ...savedStats.tiers },
    },
  }
}

export function createMetaStore(storage: StateStorage): MetaStore {
  return create<MetaState>()(
    persist<MetaState, [], [], PersistedMeta>(
      (set) => ({
        stats: emptyStats(),
        settings: DEFAULT_SETTINGS,
        recordMatch: (match) =>
          set((state) => ({ stats: recordMatch(state.stats, match) })),
        updateSettings: (patch) =>
          set((state) => ({
            settings: { ...state.settings, ...definedSettings(patch) },
          })),
        resetStats: () => set({ stats: emptyStats() }),
      }),
      {
        name: META_STORE_KEY,
        version: META_SCHEMA_VERSION,
        storage: createJSONStorage(() => storage),
        partialize: (state): PersistedMeta => ({
          stats: state.stats,
          settings: state.settings,
        }),
        merge: mergePersisted,
      },
    ),
  )
}

export const useMetaStore: MetaStore = createMetaStore(createMetaStorage())
