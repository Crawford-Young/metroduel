import {
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native'

import { StatsScreen } from '@/components/stats/stats-screen'
import {
  emptyStats,
  recordMatch,
  type MatchRecord,
  type MetaStats,
} from '@/lib/meta/stats'

function played(...matches: MatchRecord[]): MetaStats {
  return matches.reduce(recordMatch, emptyStats())
}

const rookieWin: MatchRecord = {
  mode: 'guess',
  opponent: 'rookie',
  winner: 0,
  rounds: 4,
  damageDealt: 100,
  damageTaken: 35,
  endedAt: 1,
}
const regularLoss: MatchRecord = {
  mode: 'tap',
  opponent: 'regular',
  winner: 1,
  rounds: 1,
  damageDealt: 10,
  damageTaken: 100,
  endedAt: 2,
}
const hotSeat: MatchRecord = {
  mode: 'tap',
  opponent: 'hotseat',
  winner: 1,
  rounds: 6,
  damageDealt: 80,
  damageTaken: 100,
  endedAt: 3,
}

describe('StatsScreen — fresh profile', () => {
  it('shows an empty state instead of totals and a match list', async () => {
    await render(<StatsScreen stats={emptyStats()} onBack={jest.fn()} />)

    expect(screen.getByText('No matches yet')).toBeOnTheScreen()
    expect(screen.queryByText('Recent matches')).toBeNull()
    expect(screen.queryByText('Matches played')).toBeNull()
  })

  it('opens only Rookie on the ladder; the rest read as locked', async () => {
    await render(<StatsScreen stats={emptyStats()} onBack={jest.fn()} />)

    expect(screen.getByLabelText('Rookie: 0 wins, 0 losses')).toBeOnTheScreen()
    for (const [tier, below] of [
      ['Regular', 'Rookie'],
      ['Pro', 'Regular'],
      ['Maestro', 'Pro'],
    ]) {
      const row = screen.getByLabelText(
        `${tier}, locked. Beat ${below} to unlock`,
      )
      expect(row).toBeDisabled()
    }
  })

  it('goes back on Back', async () => {
    const onBack = jest.fn()
    await render(<StatsScreen stats={emptyStats()} onBack={onBack} />)

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }))

    expect(onBack).toHaveBeenCalledTimes(1)
  })
})

describe('StatsScreen — with matches played', () => {
  it('shows the totals and both streaks', async () => {
    const stats: MetaStats = {
      ...played(rookieWin, hotSeat),
      soloStreak: 2,
      bestSoloStreak: 5,
    }
    await render(<StatsScreen stats={stats} onBack={jest.fn()} />)

    expect(screen.queryByText('No matches yet')).toBeNull()
    expect(screen.getByLabelText('Matches played: 2')).toBeOnTheScreen()
    expect(screen.getByLabelText('Hot-seat matches: 1')).toBeOnTheScreen()
    expect(screen.getByLabelText('Solo streak: 2')).toBeOnTheScreen()
    expect(screen.getByLabelText('Best solo streak: 5')).toBeOnTheScreen()
  })

  it('shows each unlocked tier’s record and unlocks one tier per beaten tier', async () => {
    await render(
      <StatsScreen
        stats={played(rookieWin, rookieWin, regularLoss)}
        onBack={jest.fn()}
      />,
    )

    expect(screen.getByLabelText('Rookie: 2 wins, 0 losses')).toBeOnTheScreen()
    expect(screen.getByLabelText('Regular: 0 wins, 1 loss')).toBeOnTheScreen()
    expect(
      screen.getByLabelText('Pro, locked. Beat Regular to unlock'),
    ).toBeDisabled()
    expect(
      screen.getByLabelText('Maestro, locked. Beat Pro to unlock'),
    ).toBeDisabled()
  })

  it('lists recent matches newest first, from the player’s side in solo', async () => {
    await render(
      <StatsScreen
        stats={played(rookieWin, regularLoss, hotSeat)}
        onBack={jest.fn()}
      />,
    )

    const items = screen.getAllByTestId('recent-match')
    expect(items).toHaveLength(3)

    expect(within(items[0]).getByText('Hot-seat · P2 won')).toBeOnTheScreen()
    expect(
      within(items[0]).getByText('Tap · 6 rounds · P1 dealt 80 · P2 dealt 100'),
    ).toBeOnTheScreen()

    expect(within(items[1]).getByText('Loss vs Regular AI')).toBeOnTheScreen()
    expect(
      within(items[1]).getByText('Tap · 1 round · dealt 10 · took 100'),
    ).toBeOnTheScreen()

    expect(within(items[2]).getByText('Win vs Rookie AI')).toBeOnTheScreen()
    expect(
      within(items[2]).getByText('Guess · 4 rounds · dealt 100 · took 35'),
    ).toBeOnTheScreen()
  })
})
