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
import { isObject, parseMatchRecord, parseStats } from '@/lib/meta/validate'

/**
 * Bump only when a saved field changes its meaning, and convert it in
 * `migrate`. An added or dropped field needs no bump: mergePersisted reads
 * every save field by field, whatever its version.
 */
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
  /**
   * A defeat a Second Wind may still overturn. Never part of `stats`:
   * recordMatch replaces it with the final result, and a relaunch counts it.
   */
  readonly pendingMatch?: MatchRecord
  /** Counts a finished match, replacing any pending one. */
  readonly recordMatch: (match: MatchRecord) => void
  readonly setPendingMatch: (match: MatchRecord) => void
  readonly updateSettings: (patch: Partial<MetaSettings>) => void
  readonly resetStats: () => void
}

/** pendingMatch is optional, so blobs saved before it existed load unchanged. */
export type PersistedMeta = Pick<
  MetaState,
  'stats' | 'settings' | 'pendingMatch'
>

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
 *
 * A saved pending match is counted here: the app was closed before a Second
 * Wind changed it. It can't count twice: the blob keeps the match apart from
 * its stats until the next write, which stores the counted stats and drops the
 * pending match together.
 */
export function mergePersisted(
  persisted: unknown,
  current: MetaState,
): MetaState {
  const saved = isObject(persisted) ? persisted : {}
  const stats = parseStats(saved.stats, current.stats)
  const pending = parseMatchRecord(saved.pendingMatch)
  return {
    ...current,
    settings: parseSettings(saved.settings, current.settings),
    stats: pending ? recordMatch(stats, pending) : stats,
    pendingMatch: undefined,
  }
}

export function createMetaStore(storage: StateStorage): MetaStore {
  return create<MetaState>()(
    persist<MetaState, [], [], PersistedMeta>(
      (set) => ({
        stats: emptyStats(),
        settings: DEFAULT_SETTINGS,
        recordMatch: (match) =>
          set((state) => ({
            stats: recordMatch(state.stats, match),
            pendingMatch: undefined,
          })),
        setPendingMatch: (match) => set({ pendingMatch: match }),
        updateSettings: (patch) =>
          set((state) => ({
            settings: { ...state.settings, ...definedSettings(patch) },
          })),
        resetStats: () => set({ stats: emptyStats(), pendingMatch: undefined }),
      }),
      {
        name: META_STORE_KEY,
        version: META_SCHEMA_VERSION,
        storage: createJSONStorage(() => storage),
        partialize: ({ stats, settings, pendingMatch }): PersistedMeta =>
          pendingMatch
            ? { stats, settings, pendingMatch }
            : { stats, settings },
        // Without this, zustand drops a save from any other version.
        migrate: (saved) => saved as PersistedMeta,
        merge: mergePersisted,
      },
    ),
  )
}

export const useMetaStore: MetaStore = createMetaStore(createMetaStorage())
