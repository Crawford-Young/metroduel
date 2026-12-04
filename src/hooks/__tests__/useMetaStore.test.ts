import type { StateStorage } from 'zustand/middleware'

import {
  DEFAULT_SETTINGS,
  META_SCHEMA_VERSION,
  META_STORE_KEY,
  createMetaStore,
  mergePersisted,
  useMetaStore,
} from '@/hooks/useMetaStore'
import { emptyStats, type MatchRecord } from '@/lib/meta/stats'

function memoryStorage(): StateStorage & {
  readonly data: Map<string, string>
} {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (name) => data.get(name) ?? null,
    setItem: (name, value) => {
      data.set(name, value)
    },
    removeItem: (name) => {
      data.delete(name)
    },
  }
}

// The app store opens its MMKV storage at import time; swap in a map we can read.
jest.mock('@/lib/meta/storage', () => {
  const data = new Map<string, string>()
  return {
    mockData: data,
    createMetaStorage: () => ({
      getItem: (name: string) => data.get(name) ?? null,
      setItem: (name: string, value: string) => {
        data.set(name, value)
      },
      removeItem: (name: string) => {
        data.delete(name)
      },
    }),
  }
})
const { mockData } = jest.requireMock<{ mockData: Map<string, string> }>(
  '@/lib/meta/storage',
)

const win: MatchRecord = {
  mode: 'guess',
  opponent: 'rookie',
  winner: 0,
  rounds: 4,
  damageDealt: 160,
  damageTaken: 30,
  endedAt: 42,
}

describe('createMetaStore', () => {
  it('starts empty with default settings', () => {
    const store = createMetaStore(memoryStorage())
    expect(store.getState().stats).toEqual(emptyStats())
    expect(store.getState().settings).toEqual(DEFAULT_SETTINGS)
  })

  it('records matches and patches settings', () => {
    const store = createMetaStore(memoryStorage())
    store.getState().recordMatch(win)
    store.getState().updateSettings({ sound: false })
    expect(store.getState().stats.tiers.rookie.wins).toBe(1)
    expect(store.getState().settings).toEqual({ sound: false, haptics: true })
  })

  it('ignores a settings patch entry that is explicitly undefined (#33)', async () => {
    const storage = memoryStorage()
    const store = createMetaStore(storage)
    store.getState().updateSettings({ sound: undefined, haptics: false })

    expect(store.getState().settings).toEqual({ sound: true, haptics: false })
    // The session and a relaunch agree: no setting flips back on rehydrate.
    const relaunched = createMetaStore(storage)
    await relaunched.persist.rehydrate()
    expect(relaunched.getState().settings).toEqual(store.getState().settings)
  })

  it('persists only data, versioned, and rehydrates it into a new store', async () => {
    const storage = memoryStorage()
    const first = createMetaStore(storage)
    first.getState().recordMatch(win)
    first.getState().updateSettings({ haptics: false })

    const saved = JSON.parse(storage.data.get(META_STORE_KEY) ?? '{}')
    expect(saved.version).toBe(META_SCHEMA_VERSION)
    expect(Object.keys(saved.state).sort()).toEqual(['settings', 'stats'])
    // JSON drops the action functions anyway; pin partialize itself.
    const partialize = first.persist.getOptions().partialize
    expect(Object.keys(partialize?.(first.getState()) ?? {}).sort()).toEqual([
      'settings',
      'stats',
    ])

    const second = createMetaStore(storage)
    await second.persist.rehydrate()
    expect(second.getState().stats.recent).toEqual([win])
    expect(second.getState().settings.haptics).toBe(false)
  })

  it('resetStats clears stats but keeps settings', () => {
    const store = createMetaStore(memoryStorage())
    store.getState().recordMatch(win)
    store.getState().updateSettings({ sound: false })
    store.getState().resetStats()
    expect(store.getState().stats).toEqual(emptyStats())
    expect(store.getState().settings.sound).toBe(false)
  })
})

const loss: MatchRecord = {
  mode: 'tap',
  opponent: 'rookie',
  winner: 1,
  rounds: 1,
  damageDealt: 0,
  damageTaken: 160,
  endedAt: 7,
}

describe('createMetaStore — pending match', () => {
  /** A store on a solo streak of 1, with `loss` pending. */
  function streakWithPendingLoss(): {
    readonly storage: ReturnType<typeof memoryStorage>
    readonly store: ReturnType<typeof createMetaStore>
  } {
    const storage = memoryStorage()
    const store = createMetaStore(storage)
    store.getState().recordMatch(win)
    store.getState().setPendingMatch(loss)
    return { storage, store }
  }

  async function relaunch(
    storage: StateStorage,
  ): Promise<ReturnType<typeof createMetaStore>> {
    const store = createMetaStore(storage)
    await store.persist.rehydrate()
    return store
  }

  it('persists a pending match without counting it yet', () => {
    const { storage, store } = streakWithPendingLoss()
    expect(store.getState().pendingMatch).toEqual(loss)
    expect(store.getState().stats.soloStreak).toBe(1)
    expect(store.getState().stats.tiers.rookie.losses).toBe(0)
    const saved = JSON.parse(storage.data.get(META_STORE_KEY) ?? '{}')
    expect(saved.state.pendingMatch).toEqual(loss)
  })

  it('counts a pending match on relaunch, exactly once', async () => {
    const { storage } = streakWithPendingLoss()
    const second = await relaunch(storage)
    expect(second.getState().pendingMatch).toBeUndefined()
    expect(second.getState().stats).toMatchObject({
      matchesPlayed: 2,
      soloStreak: 0,
      bestSoloStreak: 1,
      recent: [loss, win],
    })
    expect(second.getState().stats.tiers.rookie).toEqual({ wins: 1, losses: 1 })

    // Relaunching again before anything is written still counts it once...
    const third = await relaunch(storage)
    expect(third.getState().stats).toEqual(second.getState().stats)
    // ...and the next write stores it as counted, with nothing pending.
    third.getState().updateSettings({ sound: false })
    const saved = JSON.parse(storage.data.get(META_STORE_KEY) ?? '{}')
    expect(saved.state.pendingMatch).toBeUndefined()
    expect(saved.state.stats.matchesPlayed).toBe(2)
    expect((await relaunch(storage)).getState().stats).toEqual(
      second.getState().stats,
    )
  })

  it('replaces a pending match with the final record', async () => {
    const { storage, store } = streakWithPendingLoss()
    store.getState().recordMatch(win)
    expect(store.getState().pendingMatch).toBeUndefined()
    expect(store.getState().stats).toMatchObject({
      matchesPlayed: 2,
      soloStreak: 2,
      recent: [win, win],
    })
    const saved = JSON.parse(storage.data.get(META_STORE_KEY) ?? '{}')
    expect(Object.keys(saved.state).sort()).toEqual(['settings', 'stats'])
    expect((await relaunch(storage)).getState().stats).toEqual(
      store.getState().stats,
    )
  })
})

describe('mergePersisted', () => {
  it('fills settings and tiers added after the data was saved', async () => {
    const storage = memoryStorage()
    storage.setItem(
      META_STORE_KEY,
      JSON.stringify({
        version: META_SCHEMA_VERSION,
        state: {
          settings: { sound: false },
          stats: { matchesPlayed: 3, tiers: {} },
        },
      }),
    )
    const store = createMetaStore(storage)
    await store.persist.rehydrate()
    expect(store.getState().settings).toEqual({
      ...DEFAULT_SETTINGS,
      sound: false,
    })
    expect(store.getState().stats.matchesPlayed).toBe(3)
    expect(store.getState().stats.tiers).toEqual(emptyStats().tiers)
    expect(store.getState().pendingMatch).toBeUndefined()
  })

  it('folds a saved pending match into the stats', () => {
    const current = createMetaStore(memoryStorage()).getState()
    const merged = mergePersisted({ pendingMatch: loss }, current)
    expect(merged.pendingMatch).toBeUndefined()
    expect(merged.stats.recent).toEqual([loss])
    expect(merged.stats.tiers.rookie.losses).toBe(1)
  })

  it('keeps defaults when the saved blob has no state', () => {
    const store = createMetaStore(memoryStorage())
    const current = store.getState()
    expect(mergePersisted(undefined, current)).toEqual(current)
    expect(
      mergePersisted({ settings: { haptics: false } }, current).stats,
    ).toEqual(current.stats)
  })
})

describe('useMetaStore', () => {
  it('persists through the MMKV meta storage', () => {
    useMetaStore.getState().recordMatch(win)
    expect(useMetaStore.getState().stats.matchesPlayed).toBe(1)
    expect(mockData.get(META_STORE_KEY)).toContain('"matchesPlayed":1')
  })
})
