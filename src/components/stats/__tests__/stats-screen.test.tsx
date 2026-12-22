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
import { setFontScale } from '@/test-support/font-scale'
import { setUpNativeStyles, styleOf } from '@/test-support/native-styles'
import colors from '@/theme/colors.json'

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

  it('leaves the all-tiers total out', async () => {
    await render(<StatsScreen stats={emptyStats()} onBack={jest.fn()} />)

    expect(screen.queryByLabelText(/^All tiers/)).toBeNull()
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

  it('adds up the wins and losses across the ladder', async () => {
    await render(
      <StatsScreen
        stats={played(rookieWin, rookieWin, regularLoss, hotSeat)}
        onBack={jest.fn()}
      />,
    )

    expect(screen.getByLabelText('All tiers: 2 wins, 1 loss')).toBeOnTheScreen()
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

  it('keeps each fact on one line, until large text needs it to wrap', async () => {
    await setFontScale(1)
    await render(<StatsScreen stats={played(hotSeat)} onBack={jest.fn()} />)
    // Read raw: text queries treat a non-breaking space as a normal one.
    const drawn = (): unknown => screen.getByText(/P1 dealt/).props.children

    expect(drawn()).toContain('P1\u00a0dealt\u00a080')
    await setFontScale(3)
    expect(drawn()).toContain('P1 dealt 80')
    // The dot stays with the fact before it, so no line starts with one.
    expect(drawn()).toContain('80\u00a0· ')
  })

  it('reads each match aloud as one sentence, without the dots', async () => {
    await render(
      <StatsScreen stats={played(rookieWin, hotSeat)} onBack={jest.fn()} />,
    )

    expect(
      screen
        .getAllByTestId('recent-match')
        .map((row) => row.props.accessibilityLabel),
    ).toEqual([
      'Hot-seat, P2 won. Tap, 6 rounds, P1 dealt 80, P2 dealt 100',
      'Win vs Rookie AI. Guess, 4 rounds, dealt 100, took 35',
    ])
  })
})

describe('StatsScreen headings', () => {
  it('marks the title and every section', async () => {
    await render(<StatsScreen stats={played(rookieWin)} onBack={jest.fn()} />)

    for (const name of ['Stats', 'AI ladder', 'Recent matches']) {
      expect(screen.getByRole('header', { name })).toBeOnTheScreen()
    }
  })

  it('marks the empty state', async () => {
    await render(<StatsScreen stats={emptyStats()} onBack={jest.fn()} />)

    expect(
      screen.getByRole('header', { name: 'No matches yet' }),
    ).toBeOnTheScreen()
  })
})

describe('StatsScreen styles', () => {
  setUpNativeStyles(
    'components/stats/stats-screen.tsx',
    'components/ui/text.tsx',
  )

  it('shows wins in the accent colour only above zero', async () => {
    await render(
      <StatsScreen
        stats={played(rookieWin, rookieWin, regularLoss)}
        onBack={jest.fn()}
      />,
    )

    const winsColour = (label: RegExp, text: string): unknown =>
      styleOf(within(screen.getByLabelText(label)).getByText(text)).color
    expect(winsColour(/^All tiers/, '2 W')).toBe(colors.accent.DEFAULT)
    expect(winsColour(/^Rookie/, '2 W')).toBe(colors.accent.DEFAULT)
    expect(winsColour(/^Regular/, '0 W')).toBe(colors.foreground.DEFAULT)
  })

  it('sets the records in equal-width digits', async () => {
    await render(<StatsScreen stats={played(rookieWin)} onBack={jest.fn()} />)

    const record = within(screen.getByLabelText(/^Rookie/)).getByText(
      '1 W · 0 L',
    )
    expect(styleOf(record).fontVariant).toEqual(['tabular-nums'])
  })

  it('puts the totals two to a row, or one at accessibility text sizes', async () => {
    await setFontScale(1)
    await render(<StatsScreen stats={played(rookieWin)} onBack={jest.fn()} />)
    const basis = (): unknown =>
      styleOf(screen.getByLabelText('Matches played: 1')).flexBasis

    expect(basis()).toBe('40%')
    await setFontScale(3)
    expect(basis()).toBe('100%')
  })

  it('keeps the all-tiers total inside the screen, so it can wrap', async () => {
    await render(<StatsScreen stats={played(rookieWin)} onBack={jest.fn()} />)

    const total = screen.getByLabelText(/^All tiers/)
    expect(styleOf(total).maxWidth).toBe('100%')
    expect(total.parent && styleOf(total.parent).flexWrap).toBe('wrap')
  })

  it('sets a recent match in equal-width digits', async () => {
    await render(<StatsScreen stats={played(rookieWin)} onBack={jest.fn()} />)

    expect(styleOf(screen.getByText(/dealt 100/)).fontVariant).toEqual([
      'tabular-nums',
    ])
  })

  it('scrolls the title with the page, so it never crowds a small screen', async () => {
    await render(<StatsScreen stats={emptyStats()} onBack={jest.fn()} />)

    expect(
      within(screen.getByTestId('stats-scroll')).getByRole('header', {
        name: 'Stats',
      }),
    ).toBeOnTheScreen()
  })

  it('wraps a ladder row that is too narrow for its text', async () => {
    await render(<StatsScreen stats={emptyStats()} onBack={jest.fn()} />)

    for (const label of [/^Rookie/, /^Regular/, /^Pro/, /^Maestro/]) {
      expect(styleOf(screen.getByLabelText(label))).toMatchObject({
        flexWrap: 'wrap',
        columnGap: 7,
        rowGap: 7,
      })
    }
  })
})
