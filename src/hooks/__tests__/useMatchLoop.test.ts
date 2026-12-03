import { act, renderHook } from '@testing-library/react-native'

import {
  useMatchLoop,
  type MatchLoop,
  type UseMatchLoopOptions,
} from '@/hooks/useMatchLoop'
import { REVIVE_HP } from '@/lib/match/loop'
import { MAX_TARGET_BPM, STARTING_HP } from '@/lib/duel/types'
import type { MatchRecord } from '@/lib/meta/stats'

// rng 0: every target is 40 BPM.
const TARGET = 40
const lowRng = (): number => 0
const ENDED_AT = 1_700_000_000_000

interface Harness {
  readonly current: () => MatchLoop
  readonly onRecord: jest.Mock<void, [MatchRecord]>
  readonly round: (p1: number, p2: number) => Promise<void>
  readonly unmount: () => Promise<void>
}

async function setup(
  overrides: Partial<UseMatchLoopOptions> = {},
): Promise<Harness> {
  const onRecord = jest.fn<void, [MatchRecord]>()
  const { result, unmount } = await renderHook(() =>
    useMatchLoop({
      mode: 'tap',
      opponent: 'hotseat',
      onRecord,
      canShowAds: () => true,
      rng: lowRng,
      now: () => ENDED_AT,
      ...overrides,
    }),
  )
  const current = (): MatchLoop => result.current
  return {
    current,
    onRecord,
    round: async (p1, p2) => {
      await act(() => current().submit(p1))
      await act(() => current().submit(p2))
    },
    unmount,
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

  it('is not offered when ads cannot show, and the defeat is recorded', async () => {
    const { current, onRecord } = await defeatedSolo({
      canShowAds: () => false,
    })
    expect(current().secondWindOffered).toBe(false)
    expect(onRecord).toHaveBeenCalledTimes(1)
  })

  it('is not offered in hot-seat play', async () => {
    const { current, onRecord } = await defeatedSolo({ opponent: 'hotseat' })
    expect(current().secondWindOffered).toBe(false)
    expect(onRecord).toHaveBeenCalledTimes(1)
  })

  it('is not offered when player 1 wins', async () => {
    const { current, round } = await setup({ opponent: 'pro' })
    await round(TARGET, TARGET + STARTING_HP)
    expect(current().state.phase).toBe('victory')
    expect(current().secondWindOffered).toBe(false)
  })

  it('revives player 1 into the reveal, and records only the final end', async () => {
    const { current, onRecord, round } = await defeatedSolo()
    await act(() => current().revive())

    expect(current().state.phase).toBe('reveal')
    expect(current().state.players[0].hp).toBe(REVIVE_HP)
    expect(current().secondWindOffered).toBe(false)
    expect(onRecord).not.toHaveBeenCalled()

    await act(() => current().nextRound())
    await round(TARGET + STARTING_HP, TARGET) // falls again: no second offer
    expect(current().secondWindOffered).toBe(false)
    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(onRecord.mock.calls[0][0]).toMatchObject({
      winner: 1,
      rounds: 2,
      damageTaken: STARTING_HP + REVIVE_HP,
    })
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
