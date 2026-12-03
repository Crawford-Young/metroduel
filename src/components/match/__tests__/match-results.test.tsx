import { act, fireEvent, render, screen } from '@testing-library/react-native'

import { MatchReveal } from '@/components/match/match-reveal'
import { MatchVictory } from '@/components/match/match-victory'
import { ARMING_DELAY_MS } from '@/hooks/useArmed'
import type { RoundResult } from '@/lib/duel/types'
import { REVIVE_HP } from '@/lib/match/loop'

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

const arm = (): Promise<void> =>
  act(() => jest.advanceTimersByTime(ARMING_DELAY_MS))

const button = (name: string | RegExp): ReturnType<typeof screen.getByRole> =>
  screen.getByRole('button', { name })

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

describe('MatchReveal', () => {
  it('shows the target, both answers and how far off each was', async () => {
    await render(
      <MatchReveal names={NAMES} result={P1_WINS} onNext={jest.fn()} />,
    )

    expect(screen.getByText('Target 120')).toBeOnTheScreen()
    expect(screen.getByText('P1 118 · off 2')).toBeOnTheScreen()
    expect(screen.getByText('P2 150 · off 30')).toBeOnTheScreen()
  })

  it('names the winner and the damage with the multiplier that applied', async () => {
    await render(
      <MatchReveal names={NAMES} result={P1_WINS} onNext={jest.fn()} />,
    )

    expect(screen.getByText('P1 wins the round')).toBeOnTheScreen()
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
    await render(<MatchReveal names={NAMES} result={lost} onNext={jest.fn()} />)

    expect(screen.getByText('P2 wins the round')).toBeOnTheScreen()
    expect(
      screen.getByText(`Second Wind — back on ${REVIVE_HP} HP`),
    ).toBeOnTheScreen()
  })

  it('calls a tie with no damage', async () => {
    await render(<MatchReveal names={NAMES} result={TIE} onNext={jest.fn()} />)

    expect(screen.getByText('Tie — no damage')).toBeOnTheScreen()
    expect(screen.queryByText(/gap/)).toBeNull()
    expect(screen.queryByText(/wins/)).toBeNull()
  })

  it('ignores Next round until it has been on screen for the arming delay', async () => {
    const onNext = jest.fn()
    await render(<MatchReveal names={NAMES} result={TIE} onNext={onNext} />)

    await fireEvent.press(button('Next round'))
    await act(() => jest.advanceTimersByTime(ARMING_DELAY_MS - 1))
    await fireEvent.press(button('Next round'))
    expect(onNext).not.toHaveBeenCalled()

    await act(() => jest.advanceTimersByTime(1))
    await fireEvent.press(button('Next round'))
    expect(onNext).toHaveBeenCalledTimes(1)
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
        busy={false}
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
    expect(screen.getByText('P1 wins')).toBeOnTheScreen()
    expect(screen.getByText('3 rounds played')).toBeOnTheScreen()
    expect(screen.getByText('Final round · Target 120')).toBeOnTheScreen()
    expect(screen.getByText('P1 118 · off 2')).toBeOnTheScreen()
    expect(screen.getByText('P2 150 · off 30')).toBeOnTheScreen()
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

  it('disables its buttons while an ad is busy', async () => {
    await renderVictory({
      busy: true,
      secondWind: { onAccept: jest.fn(), noReward: false },
    })
    await arm()

    for (const name of ['Rematch', 'Exit', 'Second Wind']) {
      expect(button(name)).toBeDisabled()
    }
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

  it('says so when the ad ended without a reward', async () => {
    await renderVictory({
      winner: 1,
      result: defeat,
      secondWind: { onAccept: jest.fn(), noReward: true },
    })
    expect(screen.getByText(/No reward this time/)).toBeOnTheScreen()
  })
})
