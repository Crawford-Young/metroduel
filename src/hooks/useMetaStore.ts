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
import { isObject, parseStats } from '@/lib/meta/validate'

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

/** A saved toggle that isn't a boolean keeps its current value. */
function parseSettings(value: unknown, fallback: MetaSettings): MetaSettings {
  const saved = isObject(value) ? value : {}
  const flag = (field: unknown, other: boolean): boolean =>
    typeof field === 'boolean' ? field : other
  return {
    sound: flag(saved.sound, fallback.sound),
    haptics: flag(saved.haptics, fallback.haptics),
  }
}

/**
 * Validates persisted data field by field over today's defaults, so a settings
 * key or AI tier added in a later release gets its default, and a malformed
 * blob can't make a later read or write throw.
 */
export function mergePersisted(
  persisted: unknown,
  current: MetaState,
): MetaState {
  const saved = isObject(persisted) ? persisted : {}
  return {
    ...current,
    settings: parseSettings(saved.settings, current.settings),
    stats: parseStats(saved.stats, current.stats),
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
