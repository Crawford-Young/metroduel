import { fireEvent, render, screen } from '@testing-library/react-native'

import { MatchSetup } from '@/components/match/match-setup'
import { emptyStats, type MetaStats } from '@/lib/meta/stats'

function beaten(...tiers: (keyof MetaStats['tiers'])[]): MetaStats {
  const stats = emptyStats()
  const next = { ...stats.tiers }
  for (const tier of tiers) next[tier] = { wins: 1, losses: 0 }
  return { ...stats, tiers: next }
}

describe('MatchSetup', () => {
  it('offers both modes, with Tap the BPM picked first', async () => {
    await render(<MatchSetup stats={emptyStats()} onStart={jest.fn()} />)

    expect(
      screen.getByRole('radio', { name: /Tap the BPM/, checked: true }),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('radio', { name: /Guess the BPM/, checked: false }),
    ).toBeOnTheScreen()
    expect(
      screen.getByText('A number appears — tap that tempo.'),
    ).toBeOnTheScreen()
    expect(
      screen.getByText('Hear a tempo — guess the number.'),
    ).toBeOnTheScreen()
  })

  it('picks a mode on press', async () => {
    await render(<MatchSetup stats={emptyStats()} onStart={jest.fn()} />)

    await fireEvent.press(screen.getByRole('radio', { name: /Guess the BPM/ }))

    expect(
      screen.getByRole('radio', { name: /Guess the BPM/, checked: true }),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('radio', { name: /Tap the BPM/, checked: false }),
    ).toBeOnTheScreen()
  })

  it('defaults to solo against rookie for a new player', async () => {
    const onStart = jest.fn()
    await render(<MatchSetup stats={emptyStats()} onStart={onStart} />)

    expect(
      screen.getByRole('radio', { name: /Solo vs AI/, checked: true }),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('radio', { name: /^Rookie/, checked: true }),
    ).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('button', { name: 'Start Match' }))
    expect(onStart).toHaveBeenCalledWith({ mode: 'tap', opponent: 'rookie' })
  })

  it('renders tiers above the ladder as disabled and locked', async () => {
    await render(<MatchSetup stats={emptyStats()} onStart={jest.fn()} />)

    for (const name of ['Regular', 'Pro', 'Maestro']) {
      const tier = screen.getByRole('radio', { name: new RegExp(`^${name}`) })
      expect(tier).toBeDisabled()
      expect(tier).toHaveAccessibleName(new RegExp(`${name}, locked`))
    }
    expect(screen.getByRole('radio', { name: /^Rookie/ })).toBeEnabled()
  })

  it('ignores presses on a locked tier', async () => {
    const onStart = jest.fn()
    await render(<MatchSetup stats={emptyStats()} onStart={onStart} />)

    await fireEvent.press(screen.getByRole('radio', { name: /^Maestro/ }))
    await fireEvent.press(screen.getByRole('button', { name: 'Start Match' }))

    expect(onStart).toHaveBeenCalledWith({ mode: 'tap', opponent: 'rookie' })
  })

  it('opens the next tier once the one below is beaten, and starts there', async () => {
    const onStart = jest.fn()
    await render(<MatchSetup stats={beaten('rookie')} onStart={onStart} />)

    expect(
      screen.getByRole('radio', { name: /^Regular/, checked: true }),
    ).toBeEnabled()
    expect(screen.getByRole('radio', { name: /^Pro/ })).toBeDisabled()

    await fireEvent.press(screen.getByRole('radio', { name: /^Rookie/ }))
    await fireEvent.press(screen.getByRole('radio', { name: /Guess the BPM/ }))
    await fireEvent.press(screen.getByRole('button', { name: 'Start Match' }))

    expect(onStart).toHaveBeenCalledWith({ mode: 'guess', opponent: 'rookie' })
  })

  it('starts a hot-seat match and hides the AI tiers', async () => {
    const onStart = jest.fn()
    await render(<MatchSetup stats={emptyStats()} onStart={onStart} />)

    await fireEvent.press(screen.getByRole('radio', { name: /Hot-seat/ }))

    expect(screen.queryByRole('radio', { name: /^Rookie/ })).toBeNull()
    await fireEvent.press(screen.getByRole('button', { name: 'Start Match' }))
    expect(onStart).toHaveBeenCalledWith({ mode: 'tap', opponent: 'hotseat' })
  })

  it('remembers the AI tier across a switch to hot-seat and back', async () => {
    const onStart = jest.fn()
    await render(
      <MatchSetup stats={beaten('rookie', 'regular')} onStart={onStart} />,
    )

    await fireEvent.press(screen.getByRole('radio', { name: /^Regular/ }))
    await fireEvent.press(screen.getByRole('radio', { name: /Hot-seat/ }))
    await fireEvent.press(screen.getByRole('radio', { name: /Solo vs AI/ }))
    await fireEvent.press(screen.getByRole('button', { name: 'Start Match' }))

    expect(onStart).toHaveBeenCalledWith({ mode: 'tap', opponent: 'regular' })
  })

  it('groups the choices for assistive tech', async () => {
    await render(<MatchSetup stats={emptyStats()} onStart={jest.fn()} />)

    // RNTL's role queries only see `accessible` elements, and making a group
    // accessible would hide its radios from VoiceOver, so find it by label.
    for (const name of ['Game mode', 'Opponent', 'AI tier']) {
      expect(screen.getByLabelText(name)).toHaveProp(
        'accessibilityRole',
        'radiogroup',
      )
    }
  })
})
