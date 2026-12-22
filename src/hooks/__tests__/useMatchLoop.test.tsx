import { act, renderHook } from '@testing-library/react-native'
import { Activity, type ReactNode } from 'react'
import type { StateStorage } from 'zustand/middleware'

import {
  useMatchLoop,
  type MatchLoop,
  type UseMatchLoopOptions,
} from '@/hooks/useMatchLoop'
import { createMetaStore } from '@/hooks/useMetaStore'
import { REVIVE_HP } from '@/lib/match/loop'
import { MAX_TARGET_BPM, STARTING_HP } from '@/lib/duel/types'
import type { MatchRecord, MetaStats } from '@/lib/meta/stats'

// The app store opens MMKV at import time; this suite builds its own stores.
jest.mock('@/lib/meta/storage', () => ({
  createMetaStorage: () => ({
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  }),
}))

// rng 0: every target is 40 BPM.
const TARGET = 40
const lowRng = (): number => 0
const ENDED_AT = 1_700_000_000_000

interface Harness {
  readonly current: () => MatchLoop
  readonly onRecord: jest.Mock<void, [MatchRecord]>
  readonly onPending: jest.Mock<void, [MatchRecord]>
  /** Moves the injected clock forward. */
  readonly advance: (ms: number) => void
  readonly round: (p1: number, p2: number) => Promise<void>
  readonly unmount: () => Promise<void>
  /** Renders again, with fresh option closures. */
  readonly rerender: () => Promise<void>
}

async function setup(
  overrides: Partial<UseMatchLoopOptions> = {},
  wrapper?: (props: { children: ReactNode }) => ReactNode,
): Promise<Harness> {
  const onRecord = jest.fn<void, [MatchRecord]>()
  const onPending = jest.fn<void, [MatchRecord]>()
  let time = ENDED_AT
  const { result, unmount, rerender } = await renderHook(
    () =>
      useMatchLoop({
        mode: 'tap',
        opponent: 'hotseat',
        onRecord,
        onPending,
        canShowAds: () => true,
        rng: lowRng,
        now: () => time,
        ...overrides,
      }),
    { wrapper },
  )
  const current = (): MatchLoop => result.current
  return {
    current,
    onRecord,
    onPending,
    advance: (ms) => {
      time += ms
    },
    round: async (p1, p2) => {
      await act(() => current().submit(p1))
      await act(() => current().submit(p2))
    },
    unmount,
    rerender: () => rerender({}),
  }
}

describe('useMatchLoop — playing', () => {
  it("opens on player 1's first turn with a target from the rng", async () => {
    const { current } = await setup({ mode: 'guess' })
    expect(current().state.phase).toBe('p1-turn')
    expect(current().state.mode).toBe('guess')
    expect(current().state.target).toBe(TARGET)
    expect(current().state.roundNumber).toBe(1)
  })

  it('draws targets from Math.random by default', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(1)
    try {
      const { current } = await setup({ rng: undefined })
      expect(current().state.target).toBe(MAX_TARGET_BPM)
    } finally {
      jest.restoreAllMocks()
    }
  })

  it('resolves a round and moves on to the next', async () => {
    const { current, round } = await setup()
    await round(TARGET, TARGET + 40)
    expect(current().state.phase).toBe('reveal')

    await act(() => current().nextRound())
    expect(current().state.phase).toBe('p1-turn')
    expect(current().state.roundNumber).toBe(2)
  })
})

describe('useMatchLoop — recording', () => {
  it('records nothing while the match is on', async () => {
    const { onRecord, round } = await setup()
    await round(TARGET, TARGET + 40)
    expect(onRecord).not.toHaveBeenCalled()
  })

  it('records a finished match once, with the HP actually removed', async () => {
    const { current, onRecord, round, unmount } = await setup()
    await round(TARGET, TARGET + 100) // P2 on 60, P1 now x2
    await act(() => current().nextRound())
    await round(TARGET, TARGET + 100) // 200 raw damage, 60 removed

    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(onRecord).toHaveBeenCalledWith({
      mode: 'tap',
      opponent: 'hotseat',
      winner: 0,
      rounds: 2,
      damageDealt: STARTING_HP,
      damageTaken: 0,
      endedAt: ENDED_AT,
    })

    await act(() => current().finish())
    await unmount()
    expect(onRecord).toHaveBeenCalledTimes(1)
  })

  it('stamps the record with the wall clock by default', async () => {
    jest.useFakeTimers({ now: ENDED_AT + 5 })
    try {
      const { onRecord, round } = await setup({ now: undefined })
      await round(TARGET, TARGET + STARTING_HP)
      expect(onRecord.mock.calls[0][0].endedAt).toBe(ENDED_AT + 5)
    } finally {
      jest.useRealTimers()
    }
  })

  it('stamps endedAt when the match ends, not when the player leaves', async () => {
    const { current, onRecord, round, advance } = await setup({
      opponent: 'rookie',
    })
    await round(TARGET + STARTING_HP, TARGET) // a defeat: the offer opens
    advance(60_000)
    await act(() => current().finish())
    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(onRecord.mock.calls[0][0].endedAt).toBe(ENDED_AT)
  })

  it('records the old match on a rematch, then the new one when it ends', async () => {
    const { current, onRecord, round } = await setup({ opponent: 'rookie' })
    await round(TARGET, TARGET + STARTING_HP)
    await act(() => current().rematch())

    expect(current().state.phase).toBe('p1-turn')
    expect(current().state.roundNumber).toBe(1)
    expect(onRecord).toHaveBeenCalledTimes(1)

    await round(TARGET + 30, TARGET) // the tally starts from zero again
    await act(() => current().nextRound())
    await round(TARGET, TARGET + STARTING_HP)
    expect(onRecord).toHaveBeenCalledTimes(2)
    expect(onRecord.mock.calls[1][0]).toMatchObject({
      opponent: 'rookie',
      winner: 0,
      rounds: 2,
      damageDealt: STARTING_HP,
      damageTaken: 30,
    })
  })
})

describe('useMatchLoop — Second Wind', () => {
  /** Solo, and player 1 loses round 1 by a full health bar. */
  async function defeatedSolo(
    overrides: Partial<UseMatchLoopOptions> = {},
  ): Promise<Harness> {
    const harness = await setup({ opponent: 'pro', ...overrides })
    await harness.round(TARGET + STARTING_HP, TARGET)
    return harness
  }

  it('is offered when player 1 falls in solo play and ads can show', async () => {
    const { current, onRecord } = await defeatedSolo()
    expect(current().state.phase).toBe('victory')
    expect(current().secondWindOffered).toBe(true)
    expect(onRecord).not.toHaveBeenCalled()
  })

  it('counts a defeat once when React hides and shows the screen again', async () => {
    let mode: 'visible' | 'hidden' = 'visible'
    const { round, rerender, onRecord, onPending } = await setup(
      { opponent: 'pro' },
      ({ children }) => <Activity mode={mode}>{children}</Activity>,
    )
    await round(MAX_TARGET_BPM, TARGET)
    expect(onPending).toHaveBeenCalledTimes(1)

    mode = 'hidden'
    await rerender() // runs the unmount cleanup, which records the defeat
    mode = 'visible'
    await rerender()
    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(onPending).toHaveBeenCalledTimes(1)
  })

  it('hands the defeat over as pending, once, while the offer is open', async () => {
    const { onPending, advance, rerender } = await defeatedSolo()
    advance(1000)
    await rerender()
    expect(onPending).toHaveBeenCalledTimes(1)
    expect(onPending).toHaveBeenCalledWith({
      mode: 'tap',
      opponent: 'pro',
      winner: 1,
      rounds: 1,
      damageDealt: 0,
      damageTaken: STARTING_HP,
      endedAt: ENDED_AT,
    })
  })

  it('is not offered when ads cannot show, and the defeat is recorded', async () => {
    const { current, onRecord, onPending } = await defeatedSolo({
      canShowAds: () => false,
    })
    expect(current().secondWindOffered).toBe(false)
    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(onPending).not.toHaveBeenCalled()
  })

  it('stays closed once the defeat is recorded, even if ads become ready', async () => {
    const canShowAds = jest.fn(() => false)
    const { current, onRecord, onPending, rerender } = await defeatedSolo({
      canShowAds,
    })
    canShowAds.mockReturnValue(true) // consent or the ads SDK finished late
    await rerender()
    expect(current().secondWindOffered).toBe(false)
    // A recorded defeat saved as pending would count again at the next launch.
    expect(onPending).not.toHaveBeenCalled()
    await act(() => current().finish())
    expect(onRecord).toHaveBeenCalledTimes(1)
  })

  it('stays open if ads stop being ready, so a revive still counts', async () => {
    const canShowAds = jest.fn(() => true)
    const { current, onRecord, round, rerender } = await defeatedSolo({
      canShowAds,
    })
    canShowAds.mockReturnValue(false)
    await rerender()
    expect(current().secondWindOffered).toBe(true)
    expect(onRecord).not.toHaveBeenCalled()

    await act(() => current().revive())
    await act(() => current().nextRound())
    await round(TARGET, TARGET + STARTING_HP)
    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(onRecord.mock.calls[0][0].winner).toBe(0)
  })

  it('is not offered in hot-seat play', async () => {
    const { current, onRecord, onPending } = await defeatedSolo({
      opponent: 'hotseat',
    })
    expect(current().secondWindOffered).toBe(false)
    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(onPending).not.toHaveBeenCalled()
  })

  it('is not offered when player 1 wins', async () => {
    const { current, round } = await setup({ opponent: 'pro' })
    await round(TARGET, TARGET + STARTING_HP)
    expect(current().state.phase).toBe('victory')
    expect(current().secondWindOffered).toBe(false)
  })

  it('revives player 1 into the reveal, and records only the final end', async () => {
    const { current, onRecord, onPending, round, advance } =
      await defeatedSolo()
    await act(() => current().revive())

    expect(current().state.phase).toBe('reveal')
    expect(current().state.players[0].hp).toBe(REVIVE_HP)
    expect(current().secondWindOffered).toBe(false)
    expect(onRecord).not.toHaveBeenCalled()

    advance(30_000)
    await act(() => current().nextRound())
    await round(TARGET + STARTING_HP, TARGET) // falls again: no second offer
    expect(current().secondWindOffered).toBe(false)
    expect(onPending).toHaveBeenCalledTimes(1)
    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(onRecord.mock.calls[0][0]).toMatchObject({
      winner: 1,
      rounds: 2,
      damageTaken: STARTING_HP + REVIVE_HP,
      endedAt: ENDED_AT + 30_000,
    })
  })

  it('records the original defeat if the player leaves the revived match', async () => {
    const { current, onRecord, onPending, advance } = await defeatedSolo()
    await act(() => current().revive())
    advance(30_000)
    await act(() => current().nextRound())
    await act(() => current().finish())
    await act(() => current().finish())

    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(onRecord).toHaveBeenCalledWith(onPending.mock.calls[0][0])
  })

  it('records the original defeat if the revived match goes away', async () => {
    const { current, onRecord, onPending, unmount } = await defeatedSolo()
    await act(() => current().revive())
    await unmount()
    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(onRecord).toHaveBeenCalledWith(onPending.mock.calls[0][0])
  })

  it('says the defeat stands from the revive until a rematch', async () => {
    const { current, round } = await defeatedSolo()
    expect(current().defeatStands).toBe(false)
    await act(() => current().revive())
    expect(current().defeatStands).toBe(true)

    await act(() => current().nextRound())
    await round(TARGET + STARTING_HP, TARGET)
    await act(() => current().rematch())
    expect(current().defeatStands).toBe(false)
  })

  it('starts a rematch with nothing pending', async () => {
    const { current, onRecord, onPending, round } = await defeatedSolo()
    await act(() => current().rematch())
    await round(TARGET, TARGET + 30) // the new match is on...
    await act(() => current().finish()) // ...so leaving it records nothing
    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(onPending).toHaveBeenCalledTimes(1)
  })

  it('records a declined offer when the player leaves', async () => {
    const { current, onRecord } = await defeatedSolo()
    await act(() => current().finish())
    await act(() => current().finish())
    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(onRecord.mock.calls[0][0].winner).toBe(1)
  })

  it('records a pending defeat if the screen goes away', async () => {
    const { onRecord, unmount } = await defeatedSolo()
    await unmount()
    expect(onRecord).toHaveBeenCalledTimes(1)
  })

  it('records a declined offer on rematch', async () => {
    const { current, onRecord } = await defeatedSolo()
    await act(() => current().rematch())
    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(current().state.phase).toBe('p1-turn')
  })
})

describe('useMatchLoop — kill and relaunch', () => {
  function memoryStorage(): StateStorage {
    const data = new Map<string, string>()
    return {
      getItem: (name) => data.get(name) ?? null,
      setItem: (name, value) => {
        data.set(name, value)
      },
      removeItem: (name) => {
        data.delete(name)
      },
    }
  }

  interface StoredMatch extends Harness {
    readonly storage: StateStorage
  }

  /** A match wired to a real meta store that already holds one solo win. */
  async function matchOnStore(
    overrides: Partial<UseMatchLoopOptions> = {},
  ): Promise<StoredMatch> {
    const storage = memoryStorage()
    const store = createMetaStore(storage)
    store.getState().recordMatch({
      mode: 'tap',
      opponent: 'rookie',
      winner: 0,
      rounds: 1,
      damageDealt: STARTING_HP,
      damageTaken: 0,
      endedAt: 1,
    })
    const harness = await setup({
      opponent: 'rookie',
      onRecord: store.getState().recordMatch,
      onPending: store.getState().setPendingMatch,
      ...overrides,
    })
    return { ...harness, storage }
  }

  /** The stats a fresh launch reads from the same storage. */
  function relaunchedStats(storage: StateStorage): MetaStats {
    return createMetaStore(storage).getState().stats
  }

  function expectOneLoss(storage: StateStorage): void {
    const stats = relaunchedStats(storage)
    expect(stats).toMatchObject({
      matchesPlayed: 2,
      soloStreak: 0,
      bestSoloStreak: 1,
    })
    expect(stats.tiers.rookie).toEqual({ wins: 1, losses: 1 })
    expect(stats.recent).toHaveLength(2)
    expect(stats.recent[0]).toMatchObject({ winner: 1, endedAt: ENDED_AT })
  }

  // A real kill runs no cleanup, so storage must hold the loss before any
  // unmount; an unmount that does run must not count it a second time.
  it('counts the defeat once when the app goes away on the offer screen', async () => {
    const { storage, current, round, advance, unmount } = await matchOnStore()
    await round(TARGET + STARTING_HP, TARGET)
    expect(current().secondWindOffered).toBe(true)
    advance(60_000)

    expectOneLoss(storage) // killed: no cleanup
    await unmount() // no finish(): the player never left
    expectOneLoss(storage)
    expectOneLoss(storage) // and at every later launch
  })

  it('counts the original defeat once when the app goes away mid-revive', async () => {
    const { storage, current, round, advance, unmount } = await matchOnStore()
    await round(TARGET + STARTING_HP, TARGET)
    await act(() => current().revive())
    advance(60_000)
    await act(() => current().nextRound())
    await round(TARGET, TARGET + 30)

    expectOneLoss(storage)
    await unmount()
    expectOneLoss(storage)
  })

  it('counts a revived win once, as a win only', async () => {
    const { storage, current, round, unmount } = await matchOnStore()
    await round(TARGET + STARTING_HP, TARGET)
    await act(() => current().revive())
    await act(() => current().nextRound())
    await round(TARGET, TARGET + STARTING_HP)
    await unmount()

    const stats = relaunchedStats(storage)
    expect(stats).toMatchObject({ matchesPlayed: 2, soloStreak: 2 })
    expect(stats.tiers.rookie).toEqual({ wins: 2, losses: 0 })
    expect(stats.recent[0]).toMatchObject({ winner: 0, rounds: 2 })
  })

  it('counts a declined defeat and a kill on the rematch offer separately', async () => {
    const { storage, current, round } = await matchOnStore()
    await round(TARGET + STARTING_HP, TARGET)
    await act(() => current().rematch())
    await round(TARGET + STARTING_HP, TARGET)
    expect(current().secondWindOffered).toBe(true)

    const stats = relaunchedStats(storage)
    expect(stats.matchesPlayed).toBe(3)
    expect(stats.tiers.rookie).toEqual({ wins: 1, losses: 2 })
  })

  it.each([
    ['a hot-seat match', { opponent: 'hotseat' }],
    ['a solo defeat with no offer', { canShowAds: () => false }],
  ] as const)('counts %s once', async (_, overrides) => {
    const { storage, round, unmount } = await matchOnStore(overrides)
    await round(TARGET + STARTING_HP, TARGET)
    expect(relaunchedStats(storage).matchesPlayed).toBe(2)
    await unmount()
    expect(relaunchedStats(storage).matchesPlayed).toBe(2)
  })
})
