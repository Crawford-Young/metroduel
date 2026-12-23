import {
  adsShown,
  aiAnswers,
  arm,
  button,
  canSwipeBack,
  closeAd,
  doublePress,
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

import { fireEvent, screen } from 'expo-router/testing-library'

import { useMetaStore } from '@/hooks/useMetaStore'

beforeEach(resetPhone)
afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

const expectMenu = (): void => {
  expect(button('Play', 'link')).toBeOnTheScreen()
}

async function openMatch(
  ...setup: Parameters<typeof startMatch>
): Promise<void> {
  await launch()
  await press('Play', 'link')
  await startMatch(...setup)
}

async function loseHotSeat(): Promise<void> {
  await press('Ready')
  await arm()
  await tapSteadily(EXACT_MS)
  await arm()
  await press('Ready')
  await arm()
  await tapSteadily(HOPELESS_MS)
  await arm()
}

describe('double taps on the way in and out', () => {
  it.each(['Play', 'Stats', 'Settings'])(
    'opens %s once, so one Back returns to the menu',
    async (name) => {
      await launch()
      await doublePress(button(name, 'link'))
      await press('Back')
      await wait(0)
      expectMenu()
    },
  )

  it.each(['Play', 'Stats', 'Settings'])(
    'leaves %s once on a double tap of Back',
    async (name) => {
      await launch()
      await press(name, 'link')
      await doublePress(button('Back'))
      await wait(0)
      expectMenu()
      await press('Play', 'link')
      expect(button('Start match')).toBeOnTheScreen()
    },
  )

  it('starts one match on a double tap of Start match', async () => {
    await launch()
    await press('Play', 'link')
    await doublePress(button('Start match'))
    await arm()
    expect(wordsOnScreen()).toContain('Round 1')
    expect(wordsOnScreen()).toContain('0 of 4 taps')
  })
})

describe('double taps in a match', () => {
  it('skips nobody when Ready is tapped twice', async () => {
    await openMatch('Hot-seat')
    await doublePress(button('Ready'))
    await arm()
    expect(wordsOnScreen()).toContain('0 of 4 taps')
    await tapSteadily(EXACT_MS)
    await arm()
    // The second player still gets their own handoff.
    expect(button('Ready')).toBeOnTheScreen()
  })

  it('ignores taps made before the pad is awake', async () => {
    await launch()
    await press('Play', 'link')
    await startMatch('Solo vs AI')
    await tapSteadily(EXACT_MS)
    await aiAnswers()
    await press('Next round')
    await tapPad()
    await tapPad()
    await arm()
    await tapSteadily(EXACT_MS)
    await aiAnswers()
    expect(wordsOnScreen()).toContain('You, 40 BPM, exact')
  })

  it("does not carry extra taps into the other player's turn", async () => {
    await openMatch('Hot-seat')
    await press('Ready')
    await arm()
    const pad = button('Tap')
    await tapSteadily(EXACT_MS)
    await fireEvent(pad, 'pressIn')
    await fireEvent(pad, 'pressIn')
    await arm()
    await press('Ready')
    await arm()
    expect(wordsOnScreen()).toContain('0 of 4 taps')
  })

  it('plays the tempo once for a double tap on Listen', async () => {
    await openMatch('Solo vs AI', 'Guess the BPM')
    await doublePress(button(/^Listen/))
    await wait(0)
    // One run of 8 clicks, not two on top of each other.
    expect(mockPhone.clicks).toHaveLength(8)
  })

  it('keeps the second listen after a double tap on Listen', async () => {
    await openMatch('Solo vs AI', 'Guess the BPM')
    await doublePress(button(/^Listen/))
    await wait(15_000)
    expect(button(/^Listen/)).toBeEnabled()
  })

  it('answers once on a double tap of Submit', async () => {
    await openMatch('Hot-seat', 'Guess the BPM')
    await press('Ready')
    await arm()
    await doublePress(button('Submit'))
    await arm()
    expect(button('Ready')).toBeOnTheScreen()
    expect(wordsOnScreen()).toContain('Round 1')
  })

  it('moves on one round on a double tap of Next round', async () => {
    await openMatch('Solo vs AI')
    await tapSteadily(EXACT_MS)
    await aiAnswers()
    await doublePress(button('Next round'))
    await arm()
    expect(wordsOnScreen()).toContain('Round 2')
    expect(wordsOnScreen()).toContain('0 of 4 taps')
  })

  it('stays in the match on a double tap of Exit', async () => {
    await openMatch('Solo vs AI')
    await doublePress(button('Exit'))
    expect(screen.queryByText('Leave match?')).toBeNull()
    expect(button('Tap')).toBeOnTheScreen()
  })

  it('leaves once, counting nothing, on a double tap of Leave', async () => {
    await openMatch('Solo vs AI')
    await press('Exit')
    await doublePress(button('Leave'))
    await wait(0)
    expectMenu()
    expect(played()).toBe(0)
  })
})

describe('double taps after a match', () => {
  it('shows one ad and revives once for a double tap on Second Wind', async () => {
    await openMatch('Solo vs AI')
    await loseSolo()
    await doublePress(button('Second Wind'))
    await wait(0)
    expect(adsShown('rewarded')).toBe(1)
    await closeAd('rewarded')
    await arm()
    await press('Next round')
    await arm()
    await loseSolo()
    expect(screen.queryByRole('button', { name: 'Second Wind' })).toBeNull()
    await press('Exit')
    await wait(0)
    expect(played()).toBe(1)
  })

  it('counts one match and shows one ad for a double tap on Exit', async () => {
    await openMatch('Hot-seat')
    await openAdSlot()
    await loseHotSeat()
    await doublePress(button('Exit'))
    await wait(0)
    expect(adsShown('interstitial')).toBe(1)
    await closeAd('interstitial')
    expectMenu()
    expect(played()).toBe(1)
  })

  it('counts one match and starts one for a double tap on Rematch', async () => {
    await openMatch('Hot-seat')
    await loseHotSeat()
    await doublePress(button('Rematch'))
    await wait(0)
    await arm()
    expect(wordsOnScreen()).toContain('Round 1')
    expect(button('Ready')).toBeOnTheScreen()
    expect(played()).toBe(1)
  })

  it.each([
    ['Rematch', 'Exit'],
    ['Exit', 'Rematch'],
  ])('does only the first of %s and %s', async (first, second) => {
    await openMatch('Hot-seat')
    await openAdSlot()
    await loseHotSeat()
    const other = button(second)
    await press(first)
    await fireEvent.press(other)
    await wait(0)
    expect(adsShown('interstitial')).toBe(1)
    await closeAd('interstitial')
    expect(screen.queryByRole('link', { name: 'Play' }) !== null).toBe(
      first === 'Exit',
    )
    expect(played()).toBe(1)
  })

  it('does not also leave when Second Wind and Exit are hit together', async () => {
    await openMatch('Solo vs AI')
    await loseSolo()
    const exit = button('Exit')
    await press('Second Wind')
    await fireEvent.press(exit)
    await wait(0)
    await closeAd('rewarded')
    await arm()
    expect(button('Next round')).toBeOnTheScreen()
  })
})

describe('double taps in settings', () => {
  it.each(['sound', 'haptics'] as const)(
    'leaves %s as it was after flipping it twice',
    async (key) => {
      await launch('/settings')
      const row = screen.getByTestId(`settings-${key}`)
      await fireEvent(row, 'valueChange', false)
      await fireEvent(row, 'valueChange', true)
      expect(useMetaStore.getState().settings[key]).toBe(true)
    },
  )

  it('does not wipe the stats on a double tap of Reset stats', async () => {
    await openMatch('Hot-seat')
    await loseHotSeat()
    await press('Exit')
    await wait(0)
    await press('Settings', 'link')
    await doublePress(button('Reset stats'))
    expect(played()).toBe(1)
  })

  it('opens the privacy form once on a double tap', async () => {
    await launch('/settings')
    await wait(0)
    await doublePress(button(/privacy options/i))
    await wait(0)
    expect(mockPhone.privacyForms).toBe(1)
  })
})

describe('back at any moment', () => {
  it('can be swiped away at setup but not in a match', async () => {
    await launch()
    await press('Play', 'link')
    expect(canSwipeBack()).toBe(true)
    await startMatch('Solo vs AI')
    expect(canSwipeBack()).toBe(false)
    await press('Exit')
    expect(canSwipeBack()).toBe(false)
    await press('Stay')
    await loseSolo()
    expect(screen.getByText('Match over')).toBeOnTheScreen()
    expect(canSwipeBack()).toBe(false)
    await press('Second Wind')
    await wait(0)
    expect(canSwipeBack()).toBe(false)
    await closeAd('rewarded')
  })
})
