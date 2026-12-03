import type { StateStorage } from 'zustand/middleware'

import {
  DEFAULT_SETTINGS,
  META_SCHEMA_VERSION,
  META_STORE_KEY,
  createMetaStore,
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

const win: MatchRecord = {
  mode: 'guess',
  opponent: 'rookie',
  winner: 0,
  rounds: 4,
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

  it('persists only data, versioned, and rehydrates it into a new store', async () => {
    const storage = memoryStorage()
    const first = createMetaStore(storage)
    first.getState().recordMatch(win)
    first.getState().updateSettings({ haptics: false })

    const saved = JSON.parse(storage.data.get(META_STORE_KEY) ?? '{}')
    expect(saved.version).toBe(META_SCHEMA_VERSION)
    expect(Object.keys(saved.state).sort()).toEqual(['settings', 'stats'])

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

describe('useMetaStore', () => {
  it('is backed by the MMKV meta storage', () => {
    useMetaStore.getState().recordMatch(win)
    expect(useMetaStore.getState().stats.matchesPlayed).toBe(1)
  })
})
