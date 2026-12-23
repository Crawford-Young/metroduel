import {
  aiAnswers,
  arm,
  button,
  EXACT_MS,
  HOPELESS_MS,
  launch,
  loseSolo,
  mockPhone,
  press,
  putSave,
  resetPhone,
  saveOf,
  startMatch,
  tapSteadily,
  wait,
  wordsOnScreen,
} from '@/test-support/wrong-input'

import { fireEvent, screen } from 'expo-router/testing-library'

import { useMetaStore } from '@/hooks/useMetaStore'

const NONSENSE = /NaN|Infinity|undefined|null|\[object|e\+|-\d/

const MATCH = {
  mode: 'tap',
  opponent: 'rookie',
  winner: 0,
  rounds: 3,
  damageDealt: 160,
  damageTaken: 20,
  endedAt: 1_790_000_000_000,
}

const STATS = {
  matchesPlayed: 7,
  hotSeatMatches: 2,
  soloStreak: 1,
  bestSoloStreak: 3,
  tiers: { rookie: { wins: 4, losses: 1 } },
  recent: [MATCH],
}

const QUIET = { sound: false, haptics: false }

beforeEach(resetPhone)
afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

async function expectWholeAppWorks(): Promise<void> {
  expect(button('Play', 'link')).toBeOnTheScreen()
  await press('Stats', 'link')
  expect(wordsOnScreen()).not.toMatch(NONSENSE)
  await press('Back')
  await wait(0)
  await press('Settings', 'link')
  expect(screen.getByTestId('settings-sound')).toBeOnTheScreen()
  await press('Back')
  await wait(0)
  await press('Play', 'link')
  await startMatch('Solo vs AI')
  await tapSteadily(EXACT_MS)
  await aiAnswers()
  expect(button('Next round')).toBeEnabled()
}

describe('the phone is full', () => {
  it('lets a hot-seat match end and the players leave', async () => {
    await launch()
    await press('Play', 'link')
    await startMatch('Hot-seat')
    mockPhone.diskFull = true
    await press('Ready')
    await arm()
    await tapSteadily(EXACT_MS)
    await arm()
    await press('Ready')
    await arm()
    await tapSteadily(HOPELESS_MS)
    await arm()
    expect(screen.getByText('Match over')).toBeOnTheScreen()
    await press('Exit')
    await wait(0)
    expect(button('Play', 'link')).toBeOnTheScreen()
  })

  it('lets a solo defeat end with its Second Wind on offer', async () => {
    await launch()
    await press('Play', 'link')
    await startMatch('Solo vs AI')
    mockPhone.diskFull = true
    await loseSolo()
    expect(button('Second Wind')).toBeEnabled()
  })

  it('flips a switch', async () => {
    await launch('/settings')
    mockPhone.diskFull = true
    await fireEvent(screen.getByTestId('settings-sound'), 'valueChange', false)
    expect(screen.getByTestId('settings-sound')).toHaveProp('value', false)
  })

  it('gets through a stats reset', async () => {
    putSave(saveOf({ stats: STATS, settings: QUIET }))
    await launch('/settings')
    mockPhone.diskFull = true
    await press('Reset stats')
    await arm()
    await press('Reset stats')
    expect(button('Back')).toBeOnTheScreen()
  })
})

describe('the save cannot be read', () => {
  it('starts and plays when reading throws', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    mockPhone.diskUnreadable = true
    await launch()
    await expectWholeAppWorks()
  })

  it.each([
    ['cut-off JSON', '{"state":{"stats":{"matchesPla'],
    ['empty text', ''],
    ['null', 'null'],
    ['a number', '42'],
    ['a list', '[]'],
    ['no state', '{"version":1}'],
    ['a null state', '{"state":null,"version":1}'],
    ['a text state', '{"state":"hello","version":1}'],
  ])('starts and plays on %s', async (_, text) => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    putSave(text)
    await launch()
    await expectWholeAppWorks()
  })
})

describe('part of the save is damaged', () => {
  it.each([
    ['text', 'seven'],
    ['null, as NaN is saved', null],
    ['negative', -7],
    ['a fraction', 1.5],
    ['huge', 1e308],
    ['missing', undefined],
  ])('keeps settings and good stats when a count is %s', async (_, bad) => {
    putSave(
      saveOf({ stats: { ...STATS, bestSoloStreak: bad }, settings: QUIET }),
    )
    await launch()
    const { settings, stats } = useMetaStore.getState()
    expect(settings).toEqual(QUIET)
    expect(stats.matchesPlayed).toBe(7)
    expect(stats.tiers.rookie).toEqual({ wins: 4, losses: 1 })
    await expectWholeAppWorks()
  })

  it('still lists recent matches when only the match count is lost', async () => {
    putSave(
      saveOf({ stats: { ...STATS, matchesPlayed: null }, settings: QUIET }),
    )
    await launch('/stats')
    expect(screen.getAllByTestId('recent-match')).toHaveLength(1)
  })

  it('drops only the damaged recent match', async () => {
    putSave(
      saveOf({
        stats: {
          ...STATS,
          recent: [null, { ...MATCH, damageDealt: 'lots' }, MATCH],
        },
        settings: QUIET,
      }),
    )
    await launch('/stats')
    expect(screen.getAllByTestId('recent-match')).toHaveLength(1)
    expect(wordsOnScreen()).not.toMatch(NONSENSE)
  })

  it.each([
    ['settings', { stats: STATS, settings: 'loud' }],
    ['one switch', { stats: STATS, settings: { sound: 1, haptics: false } }],
    ['no settings', { stats: STATS }],
  ])('keeps the stats when %s is damaged', async (_, state) => {
    putSave(saveOf(state))
    await launch()
    expect(useMetaStore.getState().stats.matchesPlayed).toBe(7)
    await expectWholeAppWorks()
  })

  it('keeps the settings when the stats are garbage', async () => {
    putSave(saveOf({ stats: [1, 2], settings: QUIET }))
    await launch()
    expect(useMetaStore.getState().settings).toEqual(QUIET)
    await expectWholeAppWorks()
  })
})

it('keeps settings and stats saved by an older version', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined)
  putSave(saveOf({ stats: STATS, settings: QUIET }, 0))
  await launch()
  expect(useMetaStore.getState().settings).toEqual(QUIET)
  expect(useMetaStore.getState().stats.matchesPlayed).toBe(7)
})
