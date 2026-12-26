import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native'
import { AccessibilityInfo } from 'react-native'

import { HumanTurn } from '@/components/match/human-turn'
import { ARMING_DELAY_MS } from '@/hooks/useArmed'
import type { TempoPlayback } from '@/hooks/useTempoPlayback'
import { setFontScale } from '@/test-support/font-scale'
import { setUpNativeStyles, styleOf } from '@/test-support/native-styles'
import colors from '@/theme/colors.json'

// The default text size, not the 2 of RN's Jest preset.
beforeEach(() => setFontScale(1))

function fakePlayback(): TempoPlayback & { play: jest.Mock } {
  return { play: jest.fn(async () => true) }
}

/** Lets the buttons that just appeared arm. */
const arm = (): Promise<void> =>
  act(() => jest.advanceTimersByTime(ARMING_DELAY_MS))

function fakeHaptic(): () => void {
  return jest.fn()
}

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

describe('HumanTurn — hot-seat handoff', () => {
  it('hides the round behind a look-away screen until Ready', async () => {
    await render(
      <HumanTurn
        player="P2"
        mode="tap"
        target={137}
        handoff
        onSubmit={jest.fn()}
        useTempoPlaybackImpl={fakePlayback}
        useTapHapticImpl={fakeHaptic}
      />,
    )

    expect(screen.getByRole('header', { name: "P2's turn" })).toBeOnTheScreen()
    expect(
      screen.getByText('Other player, look away. Press Ready when P2 is set.'),
    ).toBeOnTheScreen()
    expect(screen.queryByText('137')).toBeNull()

    await act(() => jest.advanceTimersByTime(ARMING_DELAY_MS))
    await fireEvent.press(screen.getByRole('button', { name: 'Ready' }))

    expect(screen.getByText('137')).toBeOnTheScreen()
    expect(screen.queryByText("P2's turn")).toBeNull()
  })

  it('ignores Ready for the arming delay, so a stray tap cannot skip it', async () => {
    await render(
      <HumanTurn
        player="P2"
        mode="tap"
        target={137}
        handoff
        onSubmit={jest.fn()}
        useTempoPlaybackImpl={fakePlayback}
        useTapHapticImpl={fakeHaptic}
      />,
    )

    expect(screen.getByRole('button', { name: 'Ready' })).toBeDisabled()
    await fireEvent.press(screen.getByRole('button', { name: 'Ready' }))
    await act(() => jest.advanceTimersByTime(ARMING_DELAY_MS - 1))
    await fireEvent.press(screen.getByRole('button', { name: 'Ready' }))
    expect(screen.getByText("P2's turn")).toBeOnTheScreen()
    expect(screen.queryByText('137')).toBeNull()

    await act(() => jest.advanceTimersByTime(1))
    await fireEvent.press(screen.getByRole('button', { name: 'Ready' }))
    expect(screen.getByText('137')).toBeOnTheScreen()
  })

  it('puts Ready in the bottom action area, apart from where the pad sits', async () => {
    await render(
      <HumanTurn
        player="P2"
        mode="tap"
        target={137}
        handoff
        onSubmit={jest.fn()}
        useTempoPlaybackImpl={fakePlayback}
        useTapHapticImpl={fakeHaptic}
      />,
    )
    const body = screen.getByTestId('match-stage-body')
    expect(within(body).queryAllByRole('button')).toHaveLength(0)
    expect(
      within(screen.getByTestId('match-actions')).getByRole('button', {
        name: 'Ready',
      }),
    ).toBeOnTheScreen()

    await act(() => jest.advanceTimersByTime(ARMING_DELAY_MS))
    await fireEvent.press(screen.getByRole('button', { name: 'Ready' }))
    // The tap pad lives in the body; the turn has no action area at all.
    expect(
      within(screen.getByTestId('match-stage-body')).getByRole('button', {
        name: 'Tap',
      }),
    ).toBeOnTheScreen()
    expect(screen.queryByTestId('match-actions')).toBeNull()
  })

  it('opens the turn on a fresh stage, so it starts scrolled to the top', async () => {
    await render(
      <HumanTurn
        player="P2"
        mode="tap"
        target={137}
        handoff
        onSubmit={jest.fn()}
        useTempoPlaybackImpl={fakePlayback}
        useTapHapticImpl={fakeHaptic}
      />,
    )
    const handoffStage = screen.getByTestId('match-stage-body')

    await arm()
    await fireEvent.press(screen.getByRole('button', { name: 'Ready' }))
    expect(screen.getByTestId('match-stage-body') === handoffStage).toBe(false)
  })

  it('goes straight to the round without a handoff', async () => {
    await render(
      <HumanTurn
        player="You"
        mode="tap"
        target={88}
        handoff={false}
        onSubmit={jest.fn()}
        useTempoPlaybackImpl={fakePlayback}
        useTapHapticImpl={fakeHaptic}
      />,
    )

    expect(screen.queryByRole('button', { name: 'Ready' })).toBeNull()
    expect(screen.getByText('88')).toBeOnTheScreen()
  })
})

describe('HumanTurn — tap mode', () => {
  it('shows the target and counts taps toward four', async () => {
    await render(
      <HumanTurn
        player="P1"
        mode="tap"
        target={100}
        handoff={false}
        onSubmit={jest.fn()}
        useTempoPlaybackImpl={fakePlayback}
        useTapHapticImpl={fakeHaptic}
      />,
    )

    expect(screen.getByText('Tap this tempo')).toBeOnTheScreen()
    expect(screen.getByLabelText('0 of 4 taps')).toBeOnTheScreen()
    expect(screen.getByLabelText('100 BPM')).toBeOnTheScreen()

    await arm()
    await fireEvent(screen.getByRole('button', { name: 'Tap' }), 'pressIn')

    expect(screen.getByLabelText('1 of 4 taps')).toBeOnTheScreen()
    // A value on the focused pad could be read out over the player's own beat.
    // Pressable fills in every key, all undefined when there is no value.
    const { accessibilityValue } = screen.getByRole('button', {
      name: 'Tap',
    }).props as { accessibilityValue?: object }
    expect(accessibilityValue ?? {}).toEqual({})
  })

  it('submits the averaged tempo on the fourth tap', async () => {
    const onSubmit = jest.fn()
    await render(
      <HumanTurn
        player="P1"
        mode="tap"
        target={100}
        handoff={false}
        onSubmit={onSubmit}
        useTempoPlaybackImpl={fakePlayback}
        useTapHapticImpl={fakeHaptic}
      />,
    )
    const tap = screen.getByRole('button', { name: 'Tap' })
    await arm()

    // Intervals of 400, 600 and 500 ms average 500 ms -> 120 BPM.
    for (const gap of [0, 400, 600, 500]) {
      await act(() => jest.advanceTimersByTime(gap))
      await fireEvent(tap, 'pressIn')
    }

    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit).toHaveBeenCalledWith(120)
  })

  it('vibrates on each of the four taps, after the tap is recorded', async () => {
    const calls: string[] = []
    await render(
      <HumanTurn
        player="P1"
        mode="tap"
        target={100}
        handoff={false}
        onSubmit={jest.fn()}
        useTapTempoImpl={() => ({
          tapCount: 0,
          tap: () => calls.push('tap'),
          reset: jest.fn(),
        })}
        useTempoPlaybackImpl={fakePlayback}
        useTapHapticImpl={() => () => calls.push('vibrate')}
      />,
    )
    await arm()
    const tap = screen.getByRole('button', { name: 'Tap' })

    for (let i = 0; i < 4; i++) await fireEvent(tap, 'pressIn')

    expect(calls).toEqual(Array(4).fill(['tap', 'vibrate']).flat())
  })
})

describe('HumanTurn — tap pad', () => {
  setUpNativeStyles(
    'components/match/beat-pips.tsx',
    'components/match/human-turn.tsx',
    'components/match/tap-pad.tsx',
    'components/ui/button.tsx',
  )

  const reduceMotion = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
  afterAll(() => reduceMotion.mockRestore())

  /** Renders the turn with its pad armed, unless told not to wait. */
  async function renderTapTurn(reduced: boolean, armed = true): Promise<void> {
    reduceMotion.mockResolvedValue(reduced)
    await render(
      <HumanTurn
        player="P1"
        mode="tap"
        target={100}
        handoff={false}
        onSubmit={jest.fn()}
        useTempoPlaybackImpl={fakePlayback}
        useTapHapticImpl={fakeHaptic}
      />,
    )
    if (armed) await arm()
  }
  const tap = (): Promise<void> =>
    fireEvent(screen.getByRole('button', { name: 'Tap' }), 'pressIn')
  const pipFills = (): unknown[] =>
    screen.getAllByTestId('beat-pip').map((pip) => styleOf(pip).backgroundColor)

  it('ignores taps for the arming delay, without fading', async () => {
    await renderTapTurn(false, false)
    const pad = screen.getByRole('button', { name: 'Tap' })
    expect(pad).toBeDisabled()
    expect(styleOf(pad).opacity).toBeUndefined()

    await act(() => jest.advanceTimersByTime(ARMING_DELAY_MS - 1))
    await tap()
    expect(screen.getByLabelText('0 of 4 taps')).toBeOnTheScreen()

    await act(() => jest.advanceTimersByTime(1))
    await tap()
    expect(screen.getByLabelText('1 of 4 taps')).toBeOnTheScreen()
  })

  it('fills one pip per tap, and moves nothing', async () => {
    await renderTapTurn(false)
    const sizes = (): unknown[] =>
      screen.getAllByTestId('beat-pip').map((pip) => {
        const { width, height, borderTopWidth } = styleOf(pip)
        return { width, height, borderTopWidth }
      })
    const before = sizes()
    expect(pipFills()).toEqual([undefined, undefined, undefined, undefined])

    await tap()
    await tap()
    const on = colors.accent.DEFAULT
    expect(pipFills()).toEqual([on, on, undefined, undefined])
    expect(sizes()).toEqual(before)
  })

  it('pulses the ring once per tap, never on its own beat', async () => {
    await renderTapTurn(false)
    // An idle pulse would be a wrong metronome next to the target.
    expect(screen.queryByTestId('tap-pulse')).toBeNull()

    await tap()
    const first = screen.getByTestId('tap-pulse')
    await tap()
    expect(screen.getByTestId('tap-pulse')).not.toBe(first)
  })

  it('keeps the ring still with Reduce Motion on', async () => {
    await renderTapTurn(true)
    await tap()
    expect(screen.queryByTestId('tap-pulse')).toBeNull()
    expect(screen.getByTestId('tap-ring')).toBeOnTheScreen()
  })

  it('lets touches through the ring to the pad', async () => {
    await renderTapTurn(false)
    await tap()
    for (const id of ['tap-ring', 'tap-pulse']) {
      expect(screen.getByTestId(id)).toHaveProp('pointerEvents', 'none')
    }
  })
})

describe('HumanTurn — guess mode', () => {
  setUpNativeStyles('components/ui/button.tsx')

  /** Renders the turn with Submit armed, unless told not to wait. */
  async function renderGuess(
    playback = fakePlayback(),
    onSubmit: jest.Mock = jest.fn(),
    armed = true,
  ): Promise<void> {
    await render(
      <HumanTurn
        player="P1"
        mode="guess"
        target={93}
        handoff={false}
        onSubmit={onSubmit}
        useTempoPlaybackImpl={() => playback}
        useTapHapticImpl={fakeHaptic}
      />,
    )
    if (armed) await arm()
  }

  it('ignores Submit for the arming delay, so a stray tap cannot answer', async () => {
    const onSubmit = jest.fn()
    await renderGuess(fakePlayback(), onSubmit, false)
    const submit = screen.getByRole('button', { name: 'Submit' })

    await act(() => jest.advanceTimersByTime(ARMING_DELAY_MS - 1))
    await fireEvent.press(submit)
    expect(onSubmit).not.toHaveBeenCalled()

    await act(() => jest.advanceTimersByTime(1))
    await fireEvent.press(submit)
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('ignores Listen for the arming delay, so a stray tap cannot use one up', async () => {
    const playback = fakePlayback()
    await renderGuess(playback, jest.fn(), false)
    const listen = screen.getByRole('button', { name: 'Listen' })

    await act(() => jest.advanceTimersByTime(ARMING_DELAY_MS - 1))
    await fireEvent.press(listen)
    expect(playback.play).not.toHaveBeenCalled()

    await act(() => jest.advanceTimersByTime(1))
    await fireEvent.press(listen)
    expect(playback.play).toHaveBeenCalledTimes(1)
  })

  it('never shows the target', async () => {
    await renderGuess()

    expect(screen.getByText('Guess the tempo')).toBeOnTheScreen()
    expect(screen.queryByText('93')).toBeNull()
  })

  it('plays eight beats of the target, with one replay', async () => {
    const playback = fakePlayback()
    await renderGuess(playback)

    await fireEvent.press(screen.getByRole('button', { name: 'Listen' }))
    expect(playback.play).toHaveBeenCalledWith(93, 8)

    const replay = screen.getByRole('button', { name: 'Listen (1 left)' })
    // Asleep, but not faded, until its own eight beats are over.
    expect(replay).toBeDisabled()
    expect(styleOf(replay).opacity).toBeUndefined()
    await act(() => jest.advanceTimersByTime((8 * 60_000) / 93 - 1))
    expect(replay).toBeDisabled()
    await act(() => jest.advanceTimersByTime(1))
    expect(replay).toBeEnabled()
    await fireEvent.press(replay)

    expect(playback.play).toHaveBeenCalledTimes(2)
    const spent = screen.getByRole('button', { name: 'Listen (0 left)' })
    expect(spent).toBeDisabled()
    expect(styleOf(spent).opacity).toBeCloseTo(0.4)
  })

  it('keeps Listen asleep for all eight beats when they start late', async () => {
    const playback = fakePlayback()
    let start: (heard: boolean) => void = () => undefined
    playback.play.mockReturnValue(
      new Promise<boolean>((resolve) => {
        start = resolve
      }),
    )
    await renderGuess(playback)
    await fireEvent.press(screen.getByRole('button', { name: 'Listen' }))
    await act(() => jest.advanceTimersByTime(1_000))
    await act(async () => start(true))

    const replay = screen.getByRole('button', { name: 'Listen (1 left)' })
    await act(() => jest.advanceTimersByTime((8 * 60_000) / 93 - 1))
    expect(replay).toBeDisabled()
    await act(() => jest.advanceTimersByTime(1))
    expect(replay).toBeEnabled()
  })

  it('keeps the listen when play() reports no sound', async () => {
    const playback = fakePlayback()
    playback.play.mockResolvedValue(false)
    await renderGuess(playback)
    await fireEvent.press(screen.getByRole('button', { name: 'Listen' }))
    expect(screen.getByRole('button', { name: 'Listen' })).toBeEnabled()
  })

  it('says so when a listen made no sound, until one is heard', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockImplementation(() => undefined)
    const note = 'No sound played. Check that Sound is on in Settings.'
    const playback = fakePlayback()
    playback.play.mockResolvedValueOnce(false)
    await renderGuess(playback)
    expect(screen.queryByText(note)).toBeNull()

    await fireEvent.press(screen.getByRole('button', { name: 'Listen' }))
    expect(screen.getByText(note)).toHaveProp(
      'accessibilityLiveRegion',
      'polite',
    )
    expect(announce).toHaveBeenCalledWith(note, { queue: true })

    await fireEvent.press(screen.getByRole('button', { name: 'Listen' }))
    expect(screen.queryByText(note)).toBeNull()
    announce.mockRestore()
  })

  it('brings Listen back even if play() never answers', async () => {
    const playback = fakePlayback()
    playback.play.mockReturnValue(new Promise(() => undefined))
    await renderGuess(playback)
    const listen = screen.getByRole('button', { name: 'Listen' })
    await fireEvent.press(listen)
    expect(listen).toBeDisabled()
    await act(() => jest.advanceTimersByTime((8 * 60_000) / 93))
    expect(listen).toBeEnabled()
  })

  it('tells VoiceOver what Listen does', async () => {
    await renderGuess()
    expect(screen.getByRole('button', { name: 'Listen' })).toHaveProp(
      'accessibilityHint',
      'Plays 8 beats of the tempo to guess',
    )
  })

  it('starts the picker mid-range and submits the picked value', async () => {
    const onSubmit = jest.fn()
    await renderGuess(fakePlayback(), onSubmit)

    const picker = screen.getByRole('adjustable', { name: 'Your guess' })
    expect(picker).toHaveAccessibilityValue({ min: 40, max: 200, now: 120 })
    expect(screen.getByTestId('bpm-thumb')).toHaveStyle({ left: '50%' })

    await fireEvent.press(screen.getByRole('button', { name: 'Raise by 10' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Raise by 1' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Lower by 10' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Lower by 10' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Lower by 1' }))

    expect(screen.getByText('110')).toBeOnTheScreen()
    expect(screen.getByTestId('bpm-thumb')).toHaveStyle({ left: '43.75%' })
    await fireEvent.press(screen.getByRole('button', { name: 'Submit' }))
    expect(onSubmit).toHaveBeenCalledWith(110)
  })

  it('steps with the screen-reader increment and decrement actions', async () => {
    await renderGuess()
    const picker = screen.getByRole('adjustable', { name: 'Your guess' })

    await fireEvent(picker, 'accessibilityAction', {
      nativeEvent: { actionName: 'increment' },
    })
    await fireEvent(picker, 'accessibilityAction', {
      nativeEvent: { actionName: 'increment' },
    })
    await fireEvent(picker, 'accessibilityAction', {
      nativeEvent: { actionName: 'decrement' },
    })

    expect(picker).toHaveAccessibilityValue({ now: 121, text: '121 BPM' })
  })

  it('repeats a step while a stepper is held', async () => {
    await renderGuess()

    const raise = screen.getByRole('button', { name: 'Raise by 1' })
    await fireEvent(raise, 'longPress')
    await act(() => jest.advanceTimersByTime(400))
    await fireEvent(raise, 'pressOut')
    await act(() => jest.advanceTimersByTime(400))

    // One step on long press, then one per 80 ms repeat: 120 + 1 + 5.
    expect(
      screen.getByRole('adjustable', { name: 'Your guess' }),
    ).toHaveAccessibilityValue({ now: 126 })
  })

  it('keeps the guess inside 40–200', async () => {
    const onSubmit = jest.fn()
    await renderGuess(fakePlayback(), onSubmit)

    const raise = screen.getByRole('button', { name: 'Raise by 10' })
    for (let i = 0; i < 10; i++) await fireEvent.press(raise)

    expect(
      screen.getByRole('adjustable', { name: 'Your guess' }),
    ).toHaveAccessibilityValue({ now: 200 })
  })
})
