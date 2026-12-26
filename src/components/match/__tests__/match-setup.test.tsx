import {
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native'
import type { TextStyle } from 'react-native'

import { MatchScreen } from '@/components/match/match-screen'
import { MatchSetup } from '@/components/match/match-setup'
import { AI_TIERS } from '@/lib/duel/ai'
import { emptyStats, type MetaStats } from '@/lib/meta/stats'
import { setFontScale } from '@/test-support/font-scale'
import { setUpNativeStyles, styleOf } from '@/test-support/native-styles'

function beaten(...tiers: (keyof MetaStats['tiers'])[]): MetaStats {
  const stats = emptyStats()
  const next = { ...stats.tiers }
  for (const tier of tiers) next[tier] = { wins: 1, losses: 0 }
  return { ...stats, tiers: next }
}

describe('MatchSetup', () => {
  it('offers both modes, with Tap the BPM picked first', async () => {
    await render(
      <MatchSetup
        stats={emptyStats()}
        onStart={jest.fn()}
        onBack={jest.fn()}
      />,
    )

    expect(
      screen.getByRole('radio', { name: /Tap the BPM/, checked: true }),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('radio', { name: /Guess the BPM/, checked: false }),
    ).toBeOnTheScreen()
  })

  it('explains the picked mode, and only that one', async () => {
    await render(
      <MatchSetup
        stats={emptyStats()}
        onStart={jest.fn()}
        onBack={jest.fn()}
      />,
    )
    const tap = 'A number appears — tap that tempo.'
    const guess = 'Hear a tempo — guess the number.'

    expect(screen.getByText(tap)).toBeOnTheScreen()
    expect(screen.queryByText(guess)).toBeNull()

    await fireEvent.press(screen.getByRole('radio', { name: /Guess the BPM/ }))

    expect(screen.getByText(guess)).toBeOnTheScreen()
    expect(screen.queryByText(tap)).toBeNull()
  })

  it('explains the picked opponent, and only that one', async () => {
    await render(
      <MatchSetup
        stats={emptyStats()}
        onStart={jest.fn()}
        onBack={jest.fn()}
      />,
    )

    expect(screen.getByText('You against the AI ladder.')).toBeOnTheScreen()
    expect(screen.queryByText('2 players, one phone.')).toBeNull()

    await fireEvent.press(screen.getByRole('radio', { name: /Hot-seat/ }))

    expect(screen.getByText('2 players, one phone.')).toBeOnTheScreen()
    expect(screen.queryByText('You against the AI ladder.')).toBeNull()
  })

  it('titles the screen for assistive tech, and goes back on Back', async () => {
    const onBack = jest.fn()
    await render(
      <MatchSetup stats={emptyStats()} onStart={jest.fn()} onBack={onBack} />,
    )

    expect(screen.getByRole('header', { name: 'New match' })).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }))

    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('leaves the match screen on Back', async () => {
    const onExit = jest.fn()
    await render(
      <MatchScreen
        stats={emptyStats()}
        onExit={onExit}
        onStart={jest.fn()}
        onRecord={jest.fn()}
        onPending={jest.fn()}
        ads={{
          canShowAds: () => false,
          showRewarded: async () => false,
          isInterstitialDue: () => false,
          showPostMatchInterstitial: async () => false,
        }}
        useTempoPlaybackImpl={() => ({ play: jest.fn() })}
        useTapHapticImpl={() => jest.fn()}
      />,
    )

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }))

    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it('picks a mode on press', async () => {
    await render(
      <MatchSetup
        stats={emptyStats()}
        onStart={jest.fn()}
        onBack={jest.fn()}
      />,
    )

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
    await render(
      <MatchSetup stats={emptyStats()} onStart={onStart} onBack={jest.fn()} />,
    )

    expect(
      screen.getByRole('radio', { name: /Solo vs AI/, checked: true }),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('radio', { name: /^Rookie/, checked: true }),
    ).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('button', { name: 'Start match' }))
    expect(onStart).toHaveBeenCalledWith({ mode: 'tap', opponent: 'rookie' })
  })

  it('renders tiers above the ladder as disabled and locked', async () => {
    await render(
      <MatchSetup
        stats={emptyStats()}
        onStart={jest.fn()}
        onBack={jest.fn()}
      />,
    )

    for (const name of ['Regular', 'Pro', 'Maestro']) {
      const tier = screen.getByRole('radio', { name: new RegExp(`^${name}`) })
      expect(tier).toBeDisabled()
      expect(tier).toHaveAccessibleName(new RegExp(`${name}, locked`))
    }
    expect(screen.getByRole('radio', { name: /^Rookie/ })).toBeEnabled()
  })

  it('says how to open the next tier, until the ladder is open', async () => {
    const props = { onStart: jest.fn(), onBack: jest.fn() }
    await render(<MatchSetup stats={emptyStats()} {...props} />)
    expect(screen.getByText('Beat Rookie to unlock Regular.')).toBeOnTheScreen()

    await screen.rerender(<MatchSetup stats={beaten('rookie')} {...props} />)
    expect(screen.getByText('Beat Regular to unlock Pro.')).toBeOnTheScreen()

    await screen.rerender(
      <MatchSetup stats={beaten('rookie', 'regular', 'pro')} {...props} />,
    )
    expect(screen.queryByText(/to unlock/)).toBeNull()
    expect(screen.queryByText('Locked')).toBeNull()
  })

  it('reads out the hint of the pill not picked; the other one is drawn', async () => {
    await render(
      <MatchSetup
        stats={emptyStats()}
        onStart={jest.fn()}
        onBack={jest.fn()}
      />,
    )
    const hint = (name: string): unknown =>
      screen.getByRole('radio', { name }).props.accessibilityHint
    const drawn = (name: string): string => {
      const text = hint(name)
      return typeof text === 'string' ? text : ''
    }

    const guess = drawn('Guess the BPM')
    expect(guess).not.toBe('')
    expect(screen.queryByText(guess)).toBeNull()

    await fireEvent.press(screen.getByRole('radio', { name: 'Guess the BPM' }))
    expect(hint('Guess the BPM')).toBeUndefined()
    expect(screen.getByText(guess)).toBeOnTheScreen()
  })

  it('makes each group label a heading', async () => {
    await render(
      <MatchSetup
        stats={emptyStats()}
        onStart={jest.fn()}
        onBack={jest.fn()}
      />,
    )

    for (const name of ['Game mode', 'Opponent', 'AI tier']) {
      expect(screen.getByRole('header', { name })).toBeOnTheScreen()
    }
  })

  it('tells VoiceOver what opens each locked tier', async () => {
    await render(
      <MatchSetup
        stats={emptyStats()}
        onStart={jest.fn()}
        onBack={jest.fn()}
      />,
    )

    expect(screen.getByRole('radio', { name: 'Maestro, locked' })).toHaveProp(
      'accessibilityHint',
      'Beat Pro to unlock',
    )
  })

  it('ignores presses on a locked tier', async () => {
    const onStart = jest.fn()
    await render(
      <MatchSetup stats={emptyStats()} onStart={onStart} onBack={jest.fn()} />,
    )

    await fireEvent.press(screen.getByRole('radio', { name: /^Maestro/ }))
    await fireEvent.press(screen.getByRole('button', { name: 'Start match' }))

    expect(onStart).toHaveBeenCalledWith({ mode: 'tap', opponent: 'rookie' })
  })

  it('opens the next tier once the one below is beaten, and starts there', async () => {
    const onStart = jest.fn()
    await render(
      <MatchSetup
        stats={beaten('rookie')}
        onStart={onStart}
        onBack={jest.fn()}
      />,
    )

    expect(
      screen.getByRole('radio', { name: /^Regular/, checked: true }),
    ).toBeEnabled()
    expect(screen.getByRole('radio', { name: /^Pro/ })).toBeDisabled()

    await fireEvent.press(screen.getByRole('radio', { name: /^Rookie/ }))
    await fireEvent.press(screen.getByRole('radio', { name: /Guess the BPM/ }))
    await fireEvent.press(screen.getByRole('button', { name: 'Start match' }))

    expect(onStart).toHaveBeenCalledWith({ mode: 'guess', opponent: 'rookie' })
  })

  it('starts a hot-seat match and hides the AI tiers', async () => {
    const onStart = jest.fn()
    await render(
      <MatchSetup stats={emptyStats()} onStart={onStart} onBack={jest.fn()} />,
    )

    await fireEvent.press(screen.getByRole('radio', { name: /Hot-seat/ }))

    expect(screen.queryByRole('radio', { name: /^Rookie/ })).toBeNull()
    await fireEvent.press(screen.getByRole('button', { name: 'Start match' }))
    expect(onStart).toHaveBeenCalledWith({ mode: 'tap', opponent: 'hotseat' })
  })

  it('remembers the AI tier across a switch to hot-seat and back', async () => {
    const onStart = jest.fn()
    await render(
      <MatchSetup
        stats={beaten('rookie', 'regular')}
        onStart={onStart}
        onBack={jest.fn()}
      />,
    )

    await fireEvent.press(screen.getByRole('radio', { name: /^Regular/ }))
    await fireEvent.press(screen.getByRole('radio', { name: /Hot-seat/ }))
    await fireEvent.press(screen.getByRole('radio', { name: /Solo vs AI/ }))
    await fireEvent.press(screen.getByRole('button', { name: 'Start match' }))

    expect(onStart).toHaveBeenCalledWith({ mode: 'tap', opponent: 'regular' })
  })

  it('groups the choices for assistive tech', async () => {
    await render(
      <MatchSetup
        stats={emptyStats()}
        onStart={jest.fn()}
        onBack={jest.fn()}
      />,
    )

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

describe('MatchSetup layout', () => {
  setUpNativeStyles(
    'components/match/match-setup.tsx',
    'components/ui/button.tsx',
    'components/ui/choice.tsx',
  )

  it('gives every tier card one line under its name, open or locked', async () => {
    await render(
      <MatchSetup
        stats={beaten('rookie')}
        onStart={jest.fn()}
        onBack={jest.fn()}
      />,
    )

    expect(screen.getAllByText('Open')).toHaveLength(2)
    expect(screen.getAllByText('Locked')).toHaveLength(2)
  })

  it('gives every tier card, open or locked, the same box', async () => {
    await render(
      <MatchSetup
        stats={emptyStats()}
        onStart={jest.fn()}
        onBack={jest.fn()}
      />,
    )

    const boxes = AI_TIERS.map((tier) => {
      const { minHeight, flexGrow, flexBasis, paddingTop } = styleOf(
        screen.getByRole('radio', { name: new RegExp(`^${tier}`, 'i') }),
      )
      return { minHeight, flexGrow, flexBasis, paddingTop }
    })
    expect(new Set(boxes.map((box) => JSON.stringify(box))).size).toBe(1)
    expect(boxes[0].minHeight).toBeGreaterThan(44)
  })

  it('puts the tier cards two to a row, or one at accessibility text sizes', async () => {
    await setFontScale(1)
    await render(
      <MatchSetup
        stats={emptyStats()}
        onStart={jest.fn()}
        onBack={jest.fn()}
      />,
    )
    const basis = (): unknown =>
      styleOf(screen.getByRole('radio', { name: /^Maestro/ })).flexBasis

    expect(basis()).toBe('40%')
    await setFontScale(3)
    expect(basis()).toBe('100%')
  })

  it('puts the pills side by side, or full width at accessibility text sizes', async () => {
    await setFontScale(1)
    await render(
      <MatchSetup
        stats={emptyStats()}
        onStart={jest.fn()}
        onBack={jest.fn()}
      />,
    )
    const pill = (): TextStyle =>
      styleOf(screen.getByRole('radio', { name: 'Guess the BPM' }))
    const row = (): TextStyle => styleOf(screen.getByLabelText('Game mode'))

    expect(pill().flexBasis).not.toBe('100%')
    await setFontScale(3)
    expect(pill().flexBasis).toBe('100%')
    expect(row().flexWrap).toBe('wrap')
  })

  it('keeps Start match on screen below the choices, or after them at accessibility text sizes', async () => {
    await setFontScale(1)
    await render(
      <MatchSetup
        stats={emptyStats()}
        onStart={jest.fn()}
        onBack={jest.fn()}
      />,
    )
    const scrolled = within(screen.getByTestId('setup-scroll'))
    const start = { name: 'Start match' }

    expect(screen.getByRole('button', start)).toBeOnTheScreen()
    expect(scrolled.queryByRole('button', start)).toBeNull()
    await setFontScale(3)
    expect(scrolled.getByRole('button', start)).toBeOnTheScreen()
  })

  it('runs Start match across the full width', async () => {
    await render(
      <MatchSetup
        stats={emptyStats()}
        onStart={jest.fn()}
        onBack={jest.fn()}
      />,
    )

    expect(
      styleOf(screen.getByRole('button', { name: 'Start match' })).width,
    ).toBe('100%')
  })
})
