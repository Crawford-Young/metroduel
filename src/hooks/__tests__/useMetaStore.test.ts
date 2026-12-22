import type { StateStorage } from 'zustand/middleware'

import {
  DEFAULT_SETTINGS,
  META_SCHEMA_VERSION,
  META_STORE_KEY,
  createMetaStore,
  mergePersisted,
  useMetaStore,
  type MetaStore,
} from '@/hooks/useMetaStore'
import { AI_TIERS } from '@/lib/duel/ai'
import {
  RECENT_MATCHES_LIMIT,
  emptyStats,
  isTierUnlocked,
  type MatchRecord,
} from '@/lib/meta/stats'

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

/** A store launched over `raw`, the exact text found in storage. */
async function rehydrated(raw: string): Promise<MetaStore> {
  const storage = memoryStorage()
  storage.setItem(META_STORE_KEY, raw)
  const store = createMetaStore(storage)
  await store.persist.rehydrate()
  return store
}

const blob = (state: unknown): string =>
  JSON.stringify({ version: META_SCHEMA_VERSION, state })

/** Plays every opponent and reads every unlock: what a bad blob used to break. */
function exercise(store: MetaStore): void {
  for (const opponent of [...AI_TIERS, 'hotseat'] as const) {
    store.getState().recordMatch({ ...win, opponent })
  }
  for (const tier of AI_TIERS) isTierUnlocked(store.getState().stats, tier)
}

describe('rehydrating a malformed blob', () => {
  it.each([
    ['unparseable text', '{"state":'],
    ['a null document', 'null'],
    ['a number document', '7'],
    ['no state', JSON.stringify({ version: META_SCHEMA_VERSION })],
    ['a null state', blob(null)],
    ['a string state', blob('stats')],
    ['an array state', blob([])],
    ['null stats and settings', blob({ stats: null, settings: null })],
    ['array stats and settings', blob({ stats: [], settings: [] })],
    ['null tiers', blob({ stats: { tiers: null } })],
    ['array tiers', blob({ stats: { tiers: [] } })],
    ['a null tier entry', blob({ stats: { tiers: { rookie: null } } })],
    ['a null recent', blob({ stats: { recent: null } })],
    ['an object recent', blob({ stats: { recent: {} } })],
    ['junk in recent', blob({ stats: { recent: [null, 3, 'x', [], {}] } })],
  ])('falls back to defaults and stays usable: %s', async (_, raw) => {
    const store = await rehydrated(raw)
    expect(store.getState().stats).toEqual(emptyStats())
    expect(store.getState().settings).toEqual(DEFAULT_SETTINGS)

    expect(() => exercise(store)).not.toThrow()
    expect(store.getState().stats.matchesPlayed).toBe(AI_TIERS.length + 1)
    expect(store.getState().stats.tiers.maestro.wins).toBe(1)
  })

  it('resets only the bad fields and keeps their siblings', async () => {
    const store = await rehydrated(
      blob({
        settings: { sound: false, haptics: 'no', volume: 3 },
        stats: {
          matchesPlayed: 9,
          hotSeatMatches: -1,
          soloStreak: 1.5,
          bestSoloStreak: '4',
          tiers: {
            rookie: { wins: 2, losses: 1 },
            regular: { wins: 3, losses: null },
            pro: 'won',
            legend: { wins: 1, losses: 0 },
          },
          recent: [win, { ...win, mode: 'hum' }, { ...win, endedAt: 43 }],
          extra: true,
        },
        unknown: 1,
      }),
    )

    expect(store.getState().settings).toEqual({ sound: false, haptics: true })
    expect(store.getState().stats).toStrictEqual({
      ...emptyStats(),
      matchesPlayed: 9,
      tiers: { ...emptyStats().tiers, rookie: { wins: 2, losses: 1 } },
      recent: [win, { ...win, endedAt: 43 }],
    })
    expect(() => exercise(store)).not.toThrow()
  })

  it('rejects a count too large to be finite', async () => {
    const store = await rehydrated(
      `{"version":${META_SCHEMA_VERSION},"state":{"stats":{"matchesPlayed":1e999}}}`,
    )
    expect(store.getState().stats.matchesPlayed).toBe(0)
  })

  it('caps an over-long recent list after dropping bad entries', async () => {
    const matches = Array.from(
      { length: RECENT_MATCHES_LIMIT + 3 },
      (_, endedAt) => ({ ...win, endedAt }),
    )
    const store = await rehydrated(
      blob({ stats: { recent: [null, ...matches] } }),
    )
    expect(store.getState().stats.recent).toEqual(
      matches.slice(0, RECENT_MATCHES_LIMIT),
    )
  })

  it('round-trips a valid blob unchanged', async () => {
    const storage = memoryStorage()
    const first = createMetaStore(storage)
    first.getState().updateSettings({ sound: false, haptics: false })
    exercise(first)
    first.getState().recordMatch({ ...win, mode: 'tap', winner: 1 })
    const saved = storage.data.get(META_STORE_KEY) ?? ''

    const second = await rehydrated(saved)
    expect(second.getState().stats).toStrictEqual(first.getState().stats)
    expect(second.getState().settings).toStrictEqual(first.getState().settings)
  })
})

describe('useMetaStore', () => {
  it('persists through the MMKV meta storage', () => {
    useMetaStore.getState().recordMatch(win)
    expect(useMetaStore.getState().stats.matchesPlayed).toBe(1)
    expect(mockData.get(META_STORE_KEY)).toContain('"matchesPlayed":1')
  })
})
