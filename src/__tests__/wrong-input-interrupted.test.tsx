import {
  adsShown,
  aiAnswers,
  arm,
  awayFor,
  button,
  closeAd,
  EXACT_MS,
  HOPELESS_MS,
  launch,
  loseSolo,
  mockPhone,
  openAdSlot,
  played,
  press,
  resetPhone,
  startMatch,
  tapPad,
  tapSteadily,
  wait,
  wordsOnScreen,
} from '@/test-support/wrong-input'

import { act, screen } from 'expo-router/testing-library'

import { useMetaStore } from '@/hooks/useMetaStore'

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS
const NONSENSE = /NaN|Infinity|undefined|-\d+ BPM/

beforeEach(resetPhone)
afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

async function openMatch(
  ...setup: Parameters<typeof startMatch>
): Promise<void> {
  await launch()
  await press('Play', 'link')
  await startMatch(...setup)
}

/** The phone corrects its clock; no real time passes. */
function moveClock(ms: number): void {
  jest.setSystemTime(Date.now() + ms)
}

/** Two good taps, something happens, then good taps until the turn ends. */
async function tapAround(interruption: () => Promise<void>): Promise<void> {
  await tapPad()
  await wait(EXACT_MS)
  await tapPad()
  await interruption()
  await tapSteadily(EXACT_MS)
  await aiAnswers()
}

describe('the app goes to the background', () => {
  it('keeps a turn nobody has started tapping', async () => {
    await openMatch('Solo vs AI')
    await awayFor(10 * MINUTE_MS)
    await tapSteadily(EXACT_MS)
    await aiAnswers()
    expect(wordsOnScreen()).toContain('You, 40 BPM, exact')
  })

  it('does not count the time away as part of the tapped tempo', async () => {
    await openMatch('Solo vs AI')
    await tapAround(() => awayFor(30_000))
    expect(wordsOnScreen()).toContain('You, 40 BPM, exact')
  })

  it('lets the player submit after leaving during playback', async () => {
    await openMatch('Solo vs AI', 'Guess the BPM')
    await press(/^Listen/)
    await wait(1_000)
    await awayFor(MINUTE_MS)
    await press('Submit')
    await aiAnswers()
    expect(button('Next round')).toBeEnabled()
  })

  it("gets the AI's answer once when leaving during its turn", async () => {
    await openMatch('Solo vs AI')
    await tapSteadily(EXACT_MS)
    await awayFor(MINUTE_MS)
    await arm()
    expect(wordsOnScreen()).toContain('Round 1')
    await press('Next round')
    await arm()
    expect(wordsOnScreen()).toContain('Round 2')
    expect(button('Tap')).toBeOnTheScreen()
  })

  it('still moves on after an ad that was left and closed', async () => {
    await openMatch('Solo vs AI')
    await openAdSlot()
    await loseSolo()
    await press('Exit')
    await wait(0)
    await awayFor(MINUTE_MS)
    expect(adsShown('interstitial')).toBe(1)
    await closeAd('interstitial')
    expect(button('Play', 'link')).toBeOnTheScreen()
    expect(played()).toBe(1)
  })

  it.each([
    ['one minute', MINUTE_MS],
    ['three minutes', 3 * MINUTE_MS],
  ])(
    'gives the Second Wind for an ad finished after %s away',
    async (_, away) => {
      await openMatch('Solo vs AI')
      await loseSolo()
      await press('Second Wind')
      await wait(0)
      await awayFor(away)
      await closeAd('rewarded')
      await arm()
      expect(button('Next round')).toBeOnTheScreen()
    },
  )
})

describe('the exit question mid-turn', () => {
  it('does not count the time spent on the question as tempo', async () => {
    await openMatch('Solo vs AI')
    await tapAround(async () => {
      await wait(1_000)
      await press('Exit')
      await wait(5_000)
      await press('Stay')
      await wait(1_000)
    })
    expect(wordsOnScreen()).toContain('You, 40 BPM, exact')
  })

  it('does not keep a tap made while the question is open', async () => {
    await openMatch('Solo vs AI')
    await press('Exit')
    await tapPad()
    await wait(5_000)
    await press('Stay')
    await wait(500)
    expect(wordsOnScreen()).toContain('0 of 4 taps')
    await tapSteadily(EXACT_MS)
    await aiAnswers()
    expect(wordsOnScreen()).toContain('You, 40 BPM, exact')
  })
})

describe('a call takes the sound', () => {
  it('is heard again on the next Listen after one refused', async () => {
    await openMatch('Solo vs AI', 'Guess the BPM')
    mockPhone.soundTaken = true
    await press(/^Listen/)
    await wait(MINUTE_MS)
    mockPhone.soundTaken = false
    await press(/^Listen/)
    await wait(0)
    expect(mockPhone.clicks).toHaveLength(8)
  })

  it('does not use up listens that made no sound', async () => {
    await openMatch('Solo vs AI', 'Guess the BPM')
    mockPhone.soundTaken = true
    await press(/^Listen/)
    await wait(15_000)
    await press(/^Listen/)
    await wait(15_000)
    mockPhone.soundTaken = false
    expect(button(/^Listen/)).toBeEnabled()
  })

  it.each(['suspended', 'closed'] as const)(
    'plays the second listen after the sound was %s mid-playback',
    async (state) => {
      await openMatch('Solo vs AI', 'Guess the BPM')
      await press(/^Listen/)
      await wait(2_000)
      mockPhone.contexts.forEach((context) => {
        context.state = state
      })
      mockPhone.clicks = []
      await wait(MINUTE_MS)
      await press(/^Listen/)
      await wait(0)
      expect(mockPhone.clicks).toHaveLength(8)
      expect(mockPhone.contexts.at(-1)?.state).toBe('running')
    },
  )

  it('lets a match be finished in silence', async () => {
    mockPhone.soundTaken = true
    await openMatch('Solo vs AI', 'Guess the BPM')
    await press(/^Listen/)
    await press('Submit')
    await aiAnswers()
    expect(button('Next round')).toBeEnabled()
  })
})

describe('the clock moves', () => {
  it.each([
    ['an hour forward', HOUR_MS],
    ['a day forward', DAY_MS],
    ['two seconds back', -2_000],
    ['an hour back', -HOUR_MS],
    ['a day back', -DAY_MS],
  ])('scores steady taps as played when it goes %s', async (_, jump) => {
    await openMatch('Solo vs AI')
    await tapAround(async () => {
      await wait(EXACT_MS)
      await act(async () => moveClock(jump))
    })
    expect(wordsOnScreen()).not.toMatch(NONSENSE)
    expect(wordsOnScreen()).toContain('You, 40 BPM, exact')
  })

  it.each([
    ['a day forward', DAY_MS],
    ['a day back', -DAY_MS],
  ])('keeps both matches when it goes %s between them', async (_, jump) => {
    await openMatch('Solo vs AI')
    for (const move of [jump, 0]) {
      await loseSolo()
      await press('Rematch')
      await wait(0)
      await arm()
      moveClock(move)
    }
    const { stats } = useMetaStore.getState()
    expect(stats.matchesPlayed).toBe(2)
    expect(stats.recent).toHaveLength(2)
    // Newest first, whatever the clock said, and each at the time it ended.
    const [last, first] = stats.recent.map((match) => match.endedAt)
    expect(Math.sign((last ?? NaN) - (first ?? NaN))).toBe(Math.sign(jump))
    await press('Exit')
    await press('Leave')
    await wait(0)
    await press('Stats', 'link')
    expect(screen.getAllByTestId('recent-match')).toHaveLength(2)
    expect(wordsOnScreen()).not.toMatch(NONSENSE)
  })
})

it('scores a hopeless answer as hopeless, so "exact" above means something', async () => {
  await openMatch('Solo vs AI')
  await tapSteadily(HOPELESS_MS)
  await aiAnswers()
  expect(wordsOnScreen()).not.toContain('You, 40 BPM, exact')
})
