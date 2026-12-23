import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  within,
} from '@testing-library/react-native'
import { AccessibilityInfo } from 'react-native'

import { MatchReveal } from '@/components/match/match-reveal'
import { MatchVictory } from '@/components/match/match-victory'
import { ARMING_DELAY_MS } from '@/hooks/useArmed'
import type { RoundResult } from '@/lib/duel/types'
import { REVIVE_HP } from '@/lib/match/loop'
import { setFontScale } from '@/test-support/font-scale'
import { setUpNativeStyles, styleOf } from '@/test-support/native-styles'
import colors from '@/theme/colors.json'

// The default text size, not the 2 of RN's Jest preset.
beforeEach(() => setFontScale(1))

const NAMES = ['P1', 'P2'] as const

const P1_WINS: RoundResult = {
  target: 120,
  p1Answer: 118,
  p2Answer: 150,
  p1Distance: 2,
  p2Distance: 30,
  winner: 0,
  gap: 28,
  multiplier: 2,
  damage: 56,
  defeated: false,
}

const TIE: RoundResult = {
  target: 90,
  p1Answer: 80,
  p2Answer: 100,
  p1Distance: 10,
  p2Distance: 10,
  winner: null,
  gap: 0,
  multiplier: 0,
  damage: 0,
  defeated: false,
}

const spyOnAnnounce = (): jest.SpyInstance<void, [string, object]> =>
  jest
    .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    .mockClear() // RN's own mock keeps its calls through restoreAllMocks
    .mockImplementation(() => undefined)

const arm = (): Promise<void> =>
  act(() => jest.advanceTimersByTime(ARMING_DELAY_MS))

const button = (name: string | RegExp): ReturnType<typeof screen.getByRole> =>
  screen.getByRole('button', { name })

/** Every button sits in the bottom action area, none in the body. */
function expectButtonsOnlyInActions(names: readonly string[]): void {
  const body = screen.getByTestId('match-stage-body')
  const actions = screen.getByTestId('match-actions')
  expect(within(body).queryAllByRole('button')).toHaveLength(0)
  for (const name of names) {
    expect(within(actions).getByRole('button', { name })).toBeOnTheScreen()
  }
}

beforeEach(() => jest.useFakeTimers())
afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('MatchReveal', () => {
  it('shows the target, both answers and how far off each was, signed', async () => {
    await render(
      <MatchReveal names={NAMES} result={P1_WINS} onNext={jest.fn()} />,
    )

    expect(screen.getByText('Target 120 BPM')).toBeOnTheScreen()
    const p1 = screen.getByLabelText('P1, 118 BPM, 2 too slow, closest')
    expect(within(p1).getByText('118 BPM')).toBeOnTheScreen()
    expect(within(p1).getByText('−2')).toBeOnTheScreen()
    expect(within(p1).getByText('Closest')).toBeOnTheScreen()
    const p2 = screen.getByLabelText('P2, 150 BPM, 30 too fast')
    expect(within(p2).getByText('+30')).toBeOnTheScreen()
    expect(within(p2).queryByText('Closest')).toBeNull()
  })

  it('names the winner and the damage with the multiplier that applied', async () => {
    await render(
      <MatchReveal names={NAMES} result={P1_WINS} onNext={jest.fn()} />,
    )

    expect(
      screen.getByRole('header', { name: 'P1 wins the round' }),
    ).toBeOnTheScreen()
    expect(screen.getByLabelText('P2 loses 56 HP')).toHaveTextContent(
      'P2 −56 HP',
    )
    expect(screen.getByText('28 gap × 2 = 56 damage')).toBeOnTheScreen()
  })

  it('says nothing about a Second Wind after an ordinary round', async () => {
    await render(
      <MatchReveal names={NAMES} result={P1_WINS} onNext={jest.fn()} />,
    )
    expect(screen.queryByText(/Second Wind/)).toBeNull()
  })

  it('explains a revive: the lost round, then back on the revive HP', async () => {
    // A defeat only reaches the reveal through a Second Wind.
    const lost: RoundResult = { ...P1_WINS, winner: 1, defeated: true }
    const announce = spyOnAnnounce()
    await render(<MatchReveal names={NAMES} result={lost} onNext={jest.fn()} />)

    expect(screen.getByText('P2 wins the round')).toBeOnTheScreen()
    expect(
      screen.getByText(`Second Wind — back on ${REVIVE_HP} HP`),
    ).toBeOnTheScreen()
    expect(announce).toHaveBeenCalledTimes(1)
    expect(announce.mock.calls[0][0]).toMatch(
      /P1 loses 56 HP\. Second Wind — back on 80 HP\.$/,
    )
  })

  it('calls an exact answer zero off, with no sign', async () => {
    const exact = { ...P1_WINS, p1Answer: 120, p1Distance: 0 }
    await render(
      <MatchReveal names={NAMES} result={exact} onNext={jest.fn()} />,
    )
    const p1 = screen.getByLabelText('P1, 120 BPM, exact, closest')
    expect(within(p1).getByText('0')).toBeOnTheScreen()
  })

  it('speaks of the solo player as "you"', async () => {
    const names = ['You', 'Pro AI'] as const
    await render(
      <MatchReveal names={names} result={P1_WINS} onNext={jest.fn()} />,
    )
    expect(screen.getByText('You win the round')).toBeOnTheScreen()

    const lost: RoundResult = { ...P1_WINS, winner: 1 }
    await screen.rerender(
      <MatchReveal names={names} result={lost} onNext={jest.fn()} />,
    )
    expect(screen.getByText('Pro AI wins the round')).toBeOnTheScreen()
    expect(screen.getByLabelText('You lose 56 HP')).toBeOnTheScreen()
  })

  it('announces the round, answers included', async () => {
    const announce = spyOnAnnounce()
    await render(
      <MatchReveal names={NAMES} result={P1_WINS} onNext={jest.fn()} />,
    )
    expect(announce).toHaveBeenCalledTimes(1)
    expect(announce.mock.calls[0][0]).toBe(
      'P1 wins the round. Target 120 BPM. P1, 118 BPM, 2 too slow, closest. P2, 150 BPM, 30 too fast. P2 loses 56 HP.',
    )
  })

  it('announces a tie without damage', async () => {
    const announce = spyOnAnnounce()
    await render(<MatchReveal names={NAMES} result={TIE} onNext={jest.fn()} />)
    expect(announce.mock.calls[0][0]).toBe(
      'Tie — no damage. Target 90 BPM. P1, 80 BPM, 10 too slow. P2, 100 BPM, 10 too fast.',
    )
  })

  it('calls a tie with no damage', async () => {
    await render(<MatchReveal names={NAMES} result={TIE} onNext={jest.fn()} />)

    expect(screen.getByText('Tie — no damage')).toBeOnTheScreen()
    expect(screen.queryByText(/gap/)).toBeNull()
    expect(screen.queryByText('Closest')).toBeNull()
    expect(screen.queryByText(/−\d+ HP/)).toBeNull()
    expect(screen.queryByText(/wins/)).toBeNull()
  })

  it('reports Next round disabled until it has been on screen for the arming delay', async () => {
    const onNext = jest.fn()
    await render(<MatchReveal names={NAMES} result={TIE} onNext={onNext} />)

    expect(button('Next round')).toBeDisabled()
    await fireEvent.press(button('Next round'))
    await act(() => jest.advanceTimersByTime(ARMING_DELAY_MS - 1))
    await fireEvent.press(button('Next round'))
    expect(onNext).not.toHaveBeenCalled()

    await act(() => jest.advanceTimersByTime(1))
    expect(button('Next round')).toBeEnabled()
    await fireEvent.press(button('Next round'))
    expect(onNext).toHaveBeenCalledTimes(1)
  })

  it('drops a press that began while Next round was disarmed, even if released after', async () => {
    const onNext = jest.fn()
    // Timer advances inside act, so the arming re-render lands mid-press.
    const user = userEvent.setup({
      advanceTimers: (ms) => act(() => jest.advanceTimersByTime(ms)),
    })
    await render(<MatchReveal names={NAMES} result={TIE} onNext={onNext} />)

    // Finger down at once, lifted well after the button has armed.
    await user.longPress(button('Next round'), {
      duration: ARMING_DELAY_MS * 2,
    })
    expect(onNext).not.toHaveBeenCalled()
  })

  it('keeps Next round in the bottom action area, off the body', async () => {
    await render(<MatchReveal names={NAMES} result={TIE} onNext={jest.fn()} />)
    expectButtonsOnlyInActions(['Next round'])
  })
})

describe('MatchVictory', () => {
  const defeat: RoundResult = { ...P1_WINS, winner: 1, defeated: true }

  function renderVictory(
    overrides: Partial<React.ComponentProps<typeof MatchVictory>> = {},
  ): Promise<unknown> {
    return render(
      <MatchVictory
        names={NAMES}
        winner={0}
        rounds={3}
        result={P1_WINS}
        pending="none"
        secondWind={null}
        onRematch={jest.fn()}
        onExit={jest.fn()}
        {...overrides}
      />,
    )
  }

  it('announces the winner, the rounds played and the final round', async () => {
    await renderVictory()

    expect(screen.getByText('Match over')).toBeOnTheScreen()
    expect(screen.getByRole('header', { name: 'P1 wins' })).toBeOnTheScreen()
    expect(screen.getByText('3 rounds played')).toBeOnTheScreen()
    expect(screen.getByText('Final round · Target 120 BPM')).toBeOnTheScreen()
    expect(
      screen.getByLabelText('P1, 118 BPM, 2 too slow, closest'),
    ).toBeOnTheScreen()
    expect(screen.getByLabelText('P2, 150 BPM, 30 too fast')).toBeOnTheScreen()
    expect(screen.getByLabelText('P2 loses 56 HP')).toBeOnTheScreen()
    expect(screen.getByText('28 gap × 2 = 56 damage')).toBeOnTheScreen()
  })

  it('says "round" for a one-round match', async () => {
    await renderVictory({ rounds: 1, winner: 1, result: defeat })
    expect(screen.getByText('P2 wins')).toBeOnTheScreen()
    expect(screen.getByText('1 round played')).toBeOnTheScreen()
  })

  it('arms Rematch and Exit after the arming delay', async () => {
    const onRematch = jest.fn()
    const onExit = jest.fn()
    await renderVictory({ onRematch, onExit })

    expect(button('Rematch')).toBeDisabled()
    expect(button('Exit')).toBeDisabled()
    await fireEvent.press(button('Rematch'))
    await fireEvent.press(button('Exit'))
    expect(onRematch).not.toHaveBeenCalled()
    expect(onExit).not.toHaveBeenCalled()

    await arm()
    await fireEvent.press(button('Rematch'))
    await fireEvent.press(button('Exit'))
    expect(onRematch).toHaveBeenCalledTimes(1)
    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['second-wind', 'Preparing Second Wind'],
    ['ad', 'An ad plays first, then you move on.'],
  ] as const)(
    'while %s is pending: buttons off, and says why',
    async (pending, status) => {
      const announce = spyOnAnnounce()
      await renderVictory({
        pending,
        secondWind: { onAccept: jest.fn(), noReward: false },
      })
      await arm()

      for (const name of ['Rematch', 'Exit', 'Second Wind']) {
        expect(button(name)).toBeDisabled()
      }
      const actions = within(screen.getByTestId('match-actions'))
      expect(actions.getByText(status)).toBeOnTheScreen()
      expect(announce).toHaveBeenCalledWith(status, expect.anything())
    },
  )

  it.each(['none', 'leaving'] as const)(
    'mentions no ad while pending is %s',
    async (pending) => {
      await renderVictory({ pending })
      await arm()
      for (const name of ['Rematch', 'Exit']) {
        if (pending === 'none') expect(button(name)).toBeEnabled()
        else expect(button(name)).toBeDisabled()
      }
      expect(screen.queryByText(/ad plays|Preparing/)).toBeNull()
    },
  )

  it('congratulates the solo player in the second person, and announces it', async () => {
    const announce = spyOnAnnounce()
    await renderVictory({ names: ['You', 'Pro AI'] })
    expect(screen.getByText('You win')).toBeOnTheScreen()
    expect(announce.mock.calls[0][0]).toMatch(
      /^Match over\. You win\. Target 120 BPM\./,
    )
  })

  it('keeps every button in the bottom action area, off the body', async () => {
    await renderVictory({
      winner: 1,
      result: defeat,
      secondWind: { onAccept: jest.fn(), noReward: false },
    })
    expectButtonsOnlyInActions(['Second Wind', 'Rematch', 'Exit'])
  })

  it('offers no Second Wind unless one is passed in', async () => {
    await renderVictory()
    expect(screen.queryByRole('button', { name: 'Second Wind' })).toBeNull()
  })

  it('offers a Second Wind: watch an ad to come back at half health', async () => {
    const onAccept = jest.fn()
    await renderVictory({
      winner: 1,
      result: defeat,
      secondWind: { onAccept, noReward: false },
    })

    expect(
      screen.getByText(`Watch an ad to come back with ${REVIVE_HP} HP.`),
    ).toBeOnTheScreen()
    await fireEvent.press(button('Second Wind'))
    expect(onAccept).not.toHaveBeenCalled()

    await arm()
    await fireEvent.press(button('Second Wind'))
    expect(onAccept).toHaveBeenCalledTimes(1)
  })

  // The button is pinned at normal text, and scrolls after the body at large.
  it.each([
    { fontScale: 1, order: [/^Watch an ad/, /^Final round/] },
    { fontScale: 3.571, order: [/^Final round/, /^Watch an ad/] },
  ])(
    'keeps the offer in view of its button, at $fontScale',
    async ({ fontScale, order }) => {
      await setFontScale(fontScale)
      await renderVictory({
        winner: 1,
        result: defeat,
        secondWind: { onAccept: jest.fn(), noReward: false },
      })
      const drawn = screen.getAllByText(/^(Watch an ad|Final round)/)
      expect(drawn).toHaveLength(2)
      drawn.forEach((line, i) => expect(line).toHaveTextContent(order[i]))
    },
  )

  it('says so, and announces it, when the ad ended without a reward', async () => {
    const announce = spyOnAnnounce()
    await renderVictory({
      winner: 1,
      result: defeat,
      secondWind: { onAccept: jest.fn(), noReward: false },
    })
    announce.mockClear()

    await screen.rerender(
      <MatchVictory
        names={NAMES}
        winner={1}
        rounds={3}
        result={defeat}
        pending="none"
        secondWind={{ onAccept: jest.fn(), noReward: true }}
        onRematch={jest.fn()}
        onExit={jest.fn()}
      />,
    )
    const note = 'No reward this time — try again, or play on.'
    expect(screen.getByText(note)).toBeOnTheScreen()
    expect(announce).toHaveBeenCalledTimes(1)
    expect(announce).toHaveBeenCalledWith(note, expect.anything())
  })
})

describe('result colours', () => {
  setUpNativeStyles(
    'components/match/match-reveal.tsx',
    'components/match/match-victory.tsx',
    'components/match/round-summary.tsx',
    'components/ui/button.tsx',
    'components/ui/text.tsx',
  )

  const colourOf = (text: string | RegExp): unknown =>
    styleOf(screen.getByText(text)).color
  const fillOf = (name: string): unknown =>
    styleOf(button(name)).backgroundColor

  function renderResult(
    winner: 0 | 1,
    names: readonly [string, string] = NAMES,
  ): Promise<unknown> {
    return render(
      <MatchVictory
        names={names}
        winner={winner}
        rounds={3}
        result={{ ...P1_WINS, winner, defeated: true }}
        pending="none"
        secondWind={{ onAccept: jest.fn(), noReward: false }}
        onRematch={jest.fn()}
        onExit={jest.fn()}
      />,
    )
  }

  it('gives the headline emerald only when player 1 wins', async () => {
    await renderResult(0)
    expect(colourOf('P1 wins')).toBe(colors.accent.DEFAULT)
  })

  it.each([
    ['the AI', ['You', 'Pro AI'], 'Pro AI wins'],
    ['P2', NAMES, 'P2 wins'],
  ] as const)(
    'keeps the headline neutral, not red, when %s wins',
    async (_who, names, headline) => {
      await renderResult(1, names)
      expect(colourOf(headline)).toBe(colors.foreground.DEFAULT)
    },
  )

  it('rings the closest answer in emerald, whoever gave it', async () => {
    await renderResult(1)
    const ring = (label: RegExp): unknown =>
      styleOf(screen.getByLabelText(label)).borderColor
    expect(ring(/^P2, /)).toBe(colors.accent.DEFAULT)
    expect(ring(/^P1, /)).toBe(colors.border.DEFAULT)
    expect(colourOf('P1 −56 HP')).toBe(colors.danger.DEFAULT)
  })

  it('gives solid emerald to Rematch alone', async () => {
    await renderResult(1)
    expect(fillOf('Rematch')).toBe(colors.accent.DEFAULT)
    expect(fillOf('Second Wind')).toBe(colors.background.DEFAULT)
    expect(fillOf('Exit')).toBe(colors.background.DEFAULT)
  })
})

describe('results at large text', () => {
  setUpNativeStyles(
    'components/match/match-victory.tsx',
    'components/match/round-summary.tsx',
    'components/ui/button.tsx',
  )

  it('caps the two biggest lines where "Maestro" still fits a small phone', async () => {
    await render(
      <MatchVictory
        names={NAMES}
        winner={0}
        rounds={3}
        result={P1_WINS}
        pending="none"
        secondWind={null}
        onRematch={jest.fn()}
        onExit={jest.fn()}
      />,
    )

    expect(screen.getByText('P1 wins').props.maxFontSizeMultiplier).toBe(2)
    expect(screen.getByLabelText(/P2.*56/).props.maxFontSizeMultiplier).toBe(3)
  })

  it('wraps Rematch and Exit onto two lines when they outgrow one', async () => {
    await render(
      <MatchVictory
        names={NAMES}
        winner={0}
        rounds={3}
        result={P1_WINS}
        pending="none"
        secondWind={null}
        onRematch={jest.fn()}
        onExit={jest.fn()}
      />,
    )

    const row = button('Rematch').parent
    if (!row) throw new Error('Rematch has no row')
    expect(styleOf(row).flexWrap).toBe('wrap')
    for (const name of ['Rematch', 'Exit']) {
      expect(styleOf(button(name))).toMatchObject({
        flexGrow: 1,
        maxWidth: '100%',
      })
    }
  })

  it('lets a long name take its own line above its answer', async () => {
    await render(
      <MatchReveal names={NAMES} result={P1_WINS} onNext={jest.fn()} />,
    )

    const answer = screen.getByLabelText('P1, 118 BPM, 2 too slow, closest')
    expect(styleOf(answer).flexWrap).toBe('wrap')
    expect(within(answer).getByText('P1').props.numberOfLines).toBeUndefined()
  })

  it('stacks every answer the same way at large text', async () => {
    await setFontScale(3.571)
    await render(
      <MatchReveal names={NAMES} result={P1_WINS} onNext={jest.fn()} />,
    )

    for (const label of [/^P1, /, /^P2, /]) {
      const row = styleOf(screen.getByLabelText(label))
      expect(row.flexDirection).toBeUndefined()
      expect(row.alignItems).toBe('flex-start')
    }
  })
})
