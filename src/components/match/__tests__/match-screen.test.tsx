import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native'
import { AccessibilityInfo } from 'react-native'

import { MatchScreen, type MatchAds } from '@/components/match/match-screen'
import { ARMING_DELAY_MS } from '@/hooks/useArmed'
import type { TempoPlayback } from '@/hooks/useTempoPlayback'
import { createAppAds } from '@/lib/ads/app-ads'
import type { AdsController } from '@/lib/ads/controller'
import { AI_TIER_PROFILES } from '@/lib/duel/ai'
import { STARTING_HP } from '@/lib/duel/types'
import { REVIVE_HP } from '@/lib/match/loop'
import { emptyStats, type MatchRecord } from '@/lib/meta/stats'
import { setFontScale } from '@/test-support/font-scale'

// The default text size, not the 2 of RN's Jest preset.
beforeEach(() => setFontScale(1))

// rng 0 -> every target is the bottom of the range (40 BPM) and the AI's
// answers sit at their largest low miss, clamped to 40: the AI is always exact.
const lowRng = (): number => 0
const NOW = 1_750_000_000_000

// Tap intervals (ms) against the 40 BPM target.
const EXACT = 1500 // 40 BPM
const OFF_40 = 750 // 80 BPM
const OFF_80 = 500 // 120 BPM
const OFF_160 = 300 // 200 BPM: a full health bar at x1

function fakePlayback(): TempoPlayback & { play: jest.Mock } {
  return { play: jest.fn() }
}

interface FakeAds extends MatchAds {
  readonly canShowAds: jest.Mock<boolean, []>
  readonly showRewarded: jest.Mock<Promise<boolean>, []>
  readonly isInterstitialDue: jest.Mock<boolean, []>
  readonly showPostMatchInterstitial: jest.Mock<Promise<boolean>, []>
}

function fakeAds({ canShow = false, reward = true } = {}): FakeAds {
  return {
    canShowAds: jest.fn(() => canShow),
    showRewarded: jest.fn(async () => reward),
    isInterstitialDue: jest.fn(() => false),
    showPostMatchInterstitial: jest.fn(async () => false),
  }
}

/** Lets a freshly shown button arm. */
function arm(): Promise<void> {
  return act(() => jest.advanceTimersByTime(ARMING_DELAY_MS))
}

let clock = 0
/** Four taps `intervalMs` apart; the system clock only moves forward. */
async function tapFour(intervalMs: number): Promise<void> {
  await arm()
  const tap = screen.getByRole('button', { name: 'Tap' })
  clock += 10_000
  for (let i = 0; i < 4; i++) {
    jest.setSystemTime(clock + i * intervalMs)
    await fireEvent(tap, 'pressIn')
  }
}

async function press(name: string | RegExp, role = 'button'): Promise<void> {
  await fireEvent.press(screen.getByRole(role as 'button', { name }))
}

async function pressArmed(name: string | RegExp): Promise<void> {
  await arm()
  await press(name)
}

async function tapOnce(): Promise<void> {
  await arm()
  await fireEvent(screen.getByRole('button', { name: 'Tap' }), 'pressIn')
}

/** One hot-seat round: both handoffs, then each player's four taps. */
async function hotSeatRound(p1: number, p2: number): Promise<void> {
  await pressArmed('Ready')
  await tapFour(p1)
  await pressArmed('Ready')
  await tapFour(p2)
}

/** Player 1 taps, then the rookie AI thinks and answers (always exact). */
async function soloRound(p1: number): Promise<void> {
  await tapFour(p1)
  await act(() => jest.advanceTimersByTime(AI_TIER_PROFILES.rookie.minThinkMs))
}

function health(name: string): ReturnType<typeof screen.getByRole> {
  return screen.getByRole('progressbar', {
    name: new RegExp(`^${name} health`),
  })
}

interface Rendered {
  readonly onExit: jest.Mock
  readonly onRecord: jest.Mock<void, [MatchRecord]>
  readonly onPending: jest.Mock<void, [MatchRecord]>
  readonly ads: MatchAds
}

type Overrides = Partial<
  Omit<
    React.ComponentProps<typeof MatchScreen>,
    'onExit' | 'onRecord' | 'onPending'
  >
>

async function renderScreen(overrides: Overrides = {}): Promise<Rendered> {
  const onExit = jest.fn()
  const onRecord = jest.fn<void, [MatchRecord]>()
  const onPending = jest.fn<void, [MatchRecord]>()
  const ads = overrides.ads ?? fakeAds()
  await render(
    <MatchScreen
      stats={emptyStats()}
      useTempoPlaybackImpl={fakePlayback}
      useTapHapticImpl={() => jest.fn()}
      rng={lowRng}
      now={() => NOW}
      onStart={jest.fn()}
      {...overrides}
      ads={ads}
      onExit={onExit}
      onRecord={onRecord}
      onPending={onPending}
    />,
  )
  return { onExit, onRecord, onPending, ads }
}

async function startHotSeat(overrides: Overrides = {}): Promise<Rendered> {
  const rendered = await renderScreen(overrides)
  await press(/Hot-seat/, 'radio')
  await press('Start match')
  return rendered
}

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

describe('MatchScreen — hot-seat', () => {
  it('hands the phone over before each turn and reveals the round', async () => {
    await startHotSeat()

    expect(screen.getByText("P1's turn")).toBeOnTheScreen()
    expect(screen.queryByText('Tap this tempo')).toBeNull()
    await pressArmed('Ready')
    await tapFour(EXACT)

    expect(screen.getByText("P2's turn")).toBeOnTheScreen()
    await pressArmed('Ready')
    await tapFour(OFF_40)

    expect(screen.getByText('P1 wins the round')).toBeOnTheScreen()
    expect(screen.getByText('Target 40 BPM')).toBeOnTheScreen()
    expect(
      screen.getByLabelText('P1, 40 BPM, exact, closest'),
    ).toBeOnTheScreen()
    expect(screen.getByLabelText('P2, 80 BPM, 40 too fast')).toBeOnTheScreen()
    expect(screen.getByText('40 gap × 1 = 40 damage')).toBeOnTheScreen()
    expect(health('P2')).toHaveAccessibilityValue({ now: STARTING_HP - 40 })
    expect(
      screen.getByRole('progressbar', {
        name: /^P1 health, multiplier times 2/,
      }),
    ).toBeOnTheScreen()

    await pressArmed('Next round')
    expect(screen.getByText("P1's turn")).toBeOnTheScreen()
    expect(screen.getByText('Round 2 · VS')).toBeOnTheScreen()
  })

  it('vibrates on the taps of both players', async () => {
    const vibrate = jest.fn()
    await startHotSeat({ useTapHapticImpl: () => vibrate })

    await hotSeatRound(EXACT, EXACT)

    expect(vibrate).toHaveBeenCalledTimes(8)
  })

  it('calls a tie when both players miss by the same amount', async () => {
    await startHotSeat()
    await hotSeatRound(OFF_40, OFF_40)

    expect(screen.getByText('Tie — no damage')).toBeOnTheScreen()
    expect(health('P1')).toHaveAccessibilityValue({ now: STARTING_HP })
    expect(health('P2')).toHaveAccessibilityValue({ now: STARTING_HP })
  })

  it('swallows an extra tap on the handoff and on the reveal', async () => {
    await startHotSeat()
    await pressArmed('Ready')
    await tapFour(EXACT)

    // A fifth tap lands where P2's Ready now sits: the handoff must hold.
    await press('Ready')
    expect(screen.getByText("P2's turn")).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Tap' })).toBeNull()

    await pressArmed('Ready')
    await tapFour(OFF_40)

    // Same for the result: an extra tap must not skip it.
    await press('Next round')
    expect(screen.getByText('P1 wins the round')).toBeOnTheScreen()
  })

  it('plays to victory and records the match once, with the HP removed', async () => {
    const { onRecord, onExit, ads } = await startHotSeat()
    await hotSeatRound(EXACT, OFF_80) // P2 on 80; P1 now x2
    await pressArmed('Next round')
    await hotSeatRound(EXACT, OFF_160) // 320 raw damage, 80 left to take

    expect(screen.getByText('Match over')).toBeOnTheScreen()
    expect(screen.getByText('P1 wins')).toBeOnTheScreen()
    expect(screen.getByText('2 rounds played')).toBeOnTheScreen()
    expect(screen.getByText('160 gap × 2 = 320 damage')).toBeOnTheScreen()
    expect(health('P2')).toHaveAccessibilityValue({ now: 0 })

    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(onRecord).toHaveBeenCalledWith({
      mode: 'tap',
      opponent: 'hotseat',
      winner: 0,
      rounds: 2,
      damageDealt: STARTING_HP,
      damageTaken: 0,
      endedAt: NOW,
    })

    await pressArmed('Exit')
    expect(ads.showPostMatchInterstitial).toHaveBeenCalledTimes(1)
    expect(onExit).toHaveBeenCalledTimes(1)
    expect(onRecord).toHaveBeenCalledTimes(1)
  })

  it('starts over on Rematch without recording the old match twice', async () => {
    const { onRecord } = await startHotSeat()
    await hotSeatRound(EXACT, OFF_160)
    await pressArmed('Rematch')

    expect(screen.getByText("P1's turn")).toBeOnTheScreen()
    expect(screen.getByText('Round 1 · VS')).toBeOnTheScreen()
    expect(health('P2')).toHaveAccessibilityValue({ now: STARTING_HP })
    expect(onRecord).toHaveBeenCalledTimes(1)

    await hotSeatRound(OFF_160, EXACT)
    expect(screen.getByText('P2 wins')).toBeOnTheScreen()
    expect(onRecord).toHaveBeenCalledTimes(2)
    expect(onRecord.mock.calls[1][0]).toMatchObject({
      winner: 1,
      damageTaken: STARTING_HP,
    })
  })

  it('never offers a Second Wind in hot-seat play', async () => {
    const ads = fakeAds({ canShow: true })
    const { onRecord } = await startHotSeat({ ads })
    await hotSeatRound(OFF_160, EXACT)

    expect(screen.getByText('P2 wins')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Second Wind' })).toBeNull()
    expect(onRecord).toHaveBeenCalledTimes(1)
  })

  it('waits for the post-match interstitial before leaving', async () => {
    let finishAd: (shown: boolean) => void = () => undefined
    const ads: MatchAds = {
      ...fakeAds(),
      isInterstitialDue: () => true,
      showPostMatchInterstitial: () =>
        new Promise<boolean>((resolve) => (finishAd = resolve)),
    }
    const { onExit } = await startHotSeat({ ads })
    await hotSeatRound(EXACT, OFF_160)
    await pressArmed('Exit')

    expect(onExit).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Rematch' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Exit' })).toBeDisabled()
    expect(
      screen.getByText('An ad plays first, then you move on.'),
    ).toBeOnTheScreen()

    await act(async () => finishAd(true))
    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it('shows the interstitial once every third finished match', async () => {
    const controller: AdsController = {
      enabled: true,
      canShowAds: () => true,
      start: jest.fn(),
      currentConsent: jest.fn(),
      openPrivacyOptions: jest.fn(),
      showRewarded: jest.fn(),
      showInterstitial: jest.fn(async () => true),
    }
    const { onExit } = await startHotSeat({ ads: createAppAds(controller) })

    await hotSeatRound(EXACT, OFF_160)
    await pressArmed('Rematch')
    await hotSeatRound(EXACT, OFF_160)
    await pressArmed('Rematch')
    expect(controller.showInterstitial).not.toHaveBeenCalled()

    await hotSeatRound(EXACT, OFF_160)
    await pressArmed('Exit')
    expect(controller.showInterstitial).toHaveBeenCalledTimes(1)
    expect(onExit).toHaveBeenCalledTimes(1)
  })
})

describe('MatchScreen — leaving mid-match', () => {
  it('leaves from any point of a round, recording and showing nothing', async () => {
    const { onExit, onRecord, ads } = await startHotSeat()
    // On offer at the handoff, the turn and the reveal.
    expect(screen.getByRole('button', { name: 'Exit' })).toBeEnabled()
    await pressArmed('Ready')
    expect(screen.getByRole('button', { name: 'Exit' })).toBeEnabled()
    await tapFour(EXACT)
    await pressArmed('Ready')
    await tapFour(OFF_40)

    await press('Exit')
    expect(onExit).not.toHaveBeenCalled()
    await press('Leave')
    expect(onExit).toHaveBeenCalledTimes(1)
    await screen.unmount()
    expect(onRecord).not.toHaveBeenCalled()
    expect(ads.showPostMatchInterstitial).not.toHaveBeenCalled()
  })

  it('keeps the taps so far when the player stays', async () => {
    await renderScreen()
    await press('Start match')
    await tapOnce()
    await press('Exit')
    await press('Stay')
    expect(screen.getByLabelText('1 of 4 taps')).toBeOnTheScreen()
  })

  it('keeps Exit out of the stage, away from the pad', async () => {
    await renderScreen()
    await press('Start match')
    const stage = within(screen.getByTestId('match-stage-body'))
    expect(stage.getAllByRole('button')).toHaveLength(1) // the pad
  })
})

describe('MatchScreen — solo', () => {
  it('skips the handoff and lets the AI think, then answer', async () => {
    await renderScreen()
    await press('Start match')

    expect(screen.queryByRole('button', { name: 'Ready' })).toBeNull()
    expect(health('Your')).toHaveAccessibilityValue({ now: STARTING_HP })
    expect(health('Rookie AI')).toHaveAccessibilityValue({ now: STARTING_HP })
    await tapFour(OFF_40)

    expect(screen.getByText('Rookie AI is thinking…')).toBeOnTheScreen()
    await act(() =>
      jest.advanceTimersByTime(AI_TIER_PROFILES.rookie.minThinkMs),
    )

    expect(screen.getByText('Rookie AI wins the round')).toBeOnTheScreen()
    expect(screen.getByLabelText('You, 80 BPM, 40 too fast')).toBeOnTheScreen()
    expect(
      screen.getByLabelText('Rookie AI, 40 BPM, exact, closest'),
    ).toBeOnTheScreen()
  })

  it('plays guess mode against the AI', async () => {
    const playback = fakePlayback()
    await renderScreen({ useTempoPlaybackImpl: () => playback })
    await press(/Guess the BPM/, 'radio')
    await press('Start match')

    await pressArmed('Listen')
    expect(playback.play).toHaveBeenCalledWith(40, 8)
    await press('Submit')

    expect(screen.getByText('Rookie AI is thinking…')).toBeOnTheScreen()
    await act(() =>
      jest.advanceTimersByTime(AI_TIER_PROFILES.rookie.minThinkMs),
    )
    expect(screen.getByLabelText('You, 120 BPM, 80 too fast')).toBeOnTheScreen()
  })

  it('reads its unlocked tiers from the stats it is given', async () => {
    const stats = emptyStats()
    await renderScreen({
      stats: {
        ...stats,
        tiers: { ...stats.tiers, rookie: { wins: 1, losses: 0 } },
      },
    })
    await press('Start match')

    expect(health('Regular AI')).toBeOnTheScreen()
  })

  it('offers no Second Wind when ads are off, and records the loss', async () => {
    const ads = fakeAds({ canShow: false })
    const { onRecord } = await renderScreen({ ads })
    await press('Start match')
    await soloRound(OFF_160)

    expect(screen.getByText('Rookie AI wins')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Second Wind' })).toBeNull()
    expect(ads.showRewarded).not.toHaveBeenCalled()
    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(onRecord).toHaveBeenCalledWith({
      mode: 'tap',
      opponent: 'rookie',
      winner: 1,
      rounds: 1,
      damageDealt: 0,
      damageTaken: STARTING_HP,
      endedAt: NOW,
    })
  })

  it('hands the defeat to onPending while the Second Wind is on offer', async () => {
    const { onRecord, onPending } = await renderScreen({
      ads: fakeAds({ canShow: true }),
    })
    await press('Start match')
    await soloRound(OFF_160)

    expect(
      screen.getByRole('button', { name: 'Second Wind' }),
    ).toBeOnTheScreen()
    expect(onRecord).not.toHaveBeenCalled()
    expect(onPending).toHaveBeenCalledTimes(1)
    expect(onPending).toHaveBeenCalledWith({
      mode: 'tap',
      opponent: 'rookie',
      winner: 1,
      rounds: 1,
      damageDealt: 0,
      damageTaken: STARTING_HP,
      endedAt: NOW,
    })
  })

  it('revives the player after a rewarded ad, and records only the final end', async () => {
    const ads = fakeAds({ canShow: true, reward: true })
    const { onRecord } = await renderScreen({ ads })
    await press('Start match')
    await soloRound(OFF_160)

    expect(screen.getByText('Rookie AI wins')).toBeOnTheScreen()
    expect(onRecord).not.toHaveBeenCalled()
    await pressArmed('Second Wind')

    expect(ads.showRewarded).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Rookie AI wins the round')).toBeOnTheScreen()
    expect(health('Your')).toHaveAccessibilityValue({ now: REVIVE_HP })

    await pressArmed('Next round')
    expect(screen.getByText('Round 2 · VS')).toBeOnTheScreen()
    await soloRound(OFF_160) // the AI is x2 now: the revived 80 HP is gone

    expect(screen.getByText('Rookie AI wins')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Second Wind' })).toBeNull()
    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(onRecord.mock.calls[0][0]).toMatchObject({
      winner: 1,
      rounds: 2,
      damageTaken: STARTING_HP + REVIVE_HP,
    })
  })

  it('keeps Rematch and Exit disabled, saying so, while the rewarded ad runs', async () => {
    let finishAd: (earned: boolean) => void = () => undefined
    const ads: MatchAds = {
      ...fakeAds({ canShow: true }),
      showRewarded: () =>
        new Promise<boolean>((resolve) => (finishAd = resolve)),
    }
    const { onExit } = await renderScreen({ ads })
    await press('Start match')
    await soloRound(OFF_160)
    await pressArmed('Second Wind')

    for (const name of ['Rematch', 'Exit', 'Second Wind']) {
      expect(screen.getByRole('button', { name })).toBeDisabled()
    }
    expect(screen.getByText('Preparing Second Wind')).toBeOnTheScreen()
    await press('Exit')
    expect(onExit).not.toHaveBeenCalled()

    await act(async () => finishAd(false))
    expect(screen.queryByText('Preparing Second Wind')).toBeNull()
    expect(screen.getByRole('button', { name: 'Exit' })).toBeEnabled()
  })

  it('warns that leaving a revived match counts as a loss, and records it', async () => {
    const { onExit, onRecord } = await renderScreen({
      ads: fakeAds({ canShow: true, reward: true }),
    })
    await press('Start match')
    await soloRound(OFF_160)
    await pressArmed('Second Wind')

    await press('Exit')
    expect(screen.getByText('It counts as a loss.')).toBeOnTheScreen()
    expect(screen.queryByText(/won't be saved/)).toBeNull()
    await press('Leave')
    expect(onExit).toHaveBeenCalledTimes(1)
    await screen.unmount()
    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(onRecord.mock.calls[0][0].winner).toBe(1)
  })

  it('forgets an open question when the match ends under it', async () => {
    await renderScreen({ ads: fakeAds({ canShow: true, reward: true }) })
    await press('Start match')
    await tapFour(OFF_160)
    await press('Exit')
    expect(screen.getByText('Leave match?')).toBeOnTheScreen()
    await act(() =>
      jest.advanceTimersByTime(AI_TIER_PROFILES.rookie.minThinkMs),
    )
    expect(screen.getByText('Match over')).toBeOnTheScreen()

    await pressArmed('Second Wind')
    expect(screen.getByText('Rookie AI wins the round')).toBeOnTheScreen()
    expect(screen.queryByText('Leave match?')).toBeNull()
  })

  it('changes nothing when the ad ends without a reward', async () => {
    const ads = fakeAds({ canShow: true, reward: false })
    const { onRecord, onExit } = await renderScreen({ ads })
    await press('Start match')
    await soloRound(OFF_160)
    await pressArmed('Second Wind')

    expect(ads.showRewarded).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Rookie AI wins')).toBeOnTheScreen()
    expect(screen.getByText(/No reward this time/)).toBeOnTheScreen()
    expect(health('Your')).toHaveAccessibilityValue({ now: 0 })
    expect(onRecord).not.toHaveBeenCalled()

    await press('Exit')
    expect(onExit).toHaveBeenCalledTimes(1)
    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(onRecord.mock.calls[0][0].winner).toBe(1)
  })
})

/**
 * A stray fifth tap, one beat after the fourth, lands where the tap pad was.
 * RNTL has no layout, so this proves the structure, not pixels: the pad lives
 * in the stage body, and on the screen that follows the body holds no button
 * at all (every button is in the separate action area below it). The live
 * Playwright pass hit-tests the pad's real footprint.
 */
async function strayTapWherePadWas(beatMs: number): Promise<void> {
  await act(() => jest.advanceTimersByTime(beatMs))
  const body = screen.getByTestId('match-stage-body')
  expect(within(body).queryAllByRole('button')).toHaveLength(0)
  await fireEvent.press(body)
}

function expectPadInBody(): void {
  expect(
    within(screen.getByTestId('match-stage-body')).getByRole('button', {
      name: 'Tap',
    }),
  ).toBeOnTheScreen()
}

describe.each([
  // [label, the beat (ms) of the tapping that ends in a stray tap, P1's taps for the victory run]
  ['40 BPM', EXACT, OFF_160],
  ['120 BPM', OFF_80, EXACT],
])('MatchScreen — a stray tap at %s', (_label, beat, p1ForVictory) => {
  it('presses nothing on the handoff or the reveal', async () => {
    await startHotSeat()
    await pressArmed('Ready')
    expectPadInBody()
    await tapFour(beat)
    await strayTapWherePadWas(beat)
    expect(screen.getByText("P2's turn")).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Tap' })).toBeNull()

    await pressArmed('Ready')
    expectPadInBody()
    await tapFour(beat) // same tempo: a tie, so a reveal follows
    await strayTapWherePadWas(beat)
    expect(screen.getByText('Tie — no damage')).toBeOnTheScreen()
  })

  it('presses nothing on the victory screen', async () => {
    const { onExit } = await startHotSeat()
    while (screen.queryByText('Match over') === null) {
      if (screen.queryByText(/wins the round/)) await pressArmed('Next round')
      await pressArmed('Ready')
      await tapFour(p1ForVictory)
      await pressArmed('Ready')
      expectPadInBody()
      await tapFour(beat)
    }
    await strayTapWherePadWas(beat)
    expect(screen.getByText('Match over')).toBeOnTheScreen()
    expect(onExit).not.toHaveBeenCalled()
  })
})

describe('MatchScreen at large text', () => {
  const inBody = (): ReturnType<typeof within> =>
    within(screen.getByTestId('match-stage-body'))

  it('scrolls the HUD and the buttons along with the turn', async () => {
    await setFontScale(3.571)
    await startHotSeat()

    expect(screen.getAllByTestId('hud-player-0')).toHaveLength(1)
    expect(inBody().getByTestId('hud-player-0')).toBeOnTheScreen()
    expect(inBody().getByRole('button', { name: 'Exit' })).toBeOnTheScreen()
    expect(inBody().getByRole('button', { name: 'Ready' })).toBeOnTheScreen()
    // Sharing the body with the pad, the buttons rely on their arming delay.
    expect(screen.getByRole('button', { name: 'Ready' })).toBeDisabled()
    await pressArmed('Ready')
    expect(inBody().getByRole('button', { name: 'Tap' })).toBeOnTheScreen()
  })

  it('pins the HUD above the turn at the default size', async () => {
    await startHotSeat()

    expect(screen.getAllByTestId('hud-player-0')).toHaveLength(1)
    expect(inBody().queryByTestId('hud-player-0')).toBeNull()
  })

  it('keeps the leave question open into the reveal, announced once', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockClear() // RN's own mock keeps its calls
      .mockImplementation(() => undefined)
    await setFontScale(3.571)
    await renderScreen()
    await press('Start match')
    await tapFour(OFF_40)
    await press('Exit')
    await act(() =>
      jest.advanceTimersByTime(AI_TIER_PROFILES.rookie.minThinkMs),
    )

    expect(screen.getByText('Rookie AI wins the round')).toBeOnTheScreen()
    expect(screen.getByText('Leave match?')).toBeOnTheScreen()
    const asked = announce.mock.calls.filter(([said]) =>
      said.startsWith('Leave match?'),
    )
    expect(asked).toHaveLength(1)
    announce.mockRestore()
  })

  it('keeps the taps made so far when the text size changes', async () => {
    await startHotSeat()
    await pressArmed('Ready')
    await tapOnce()

    await setFontScale(3.571)

    expect(screen.getByLabelText('1 of 4 taps')).toBeOnTheScreen()
  })
})
