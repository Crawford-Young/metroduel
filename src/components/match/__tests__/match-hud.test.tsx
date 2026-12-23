import {
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native'
import { AccessibilityInfo } from 'react-native'

import { HealthBar } from '@/components/match/health-bar'
import {
  MatchHud,
  useLeaveQuestion,
  type MatchHudProps,
} from '@/components/match/match-hud'
import { STARTING_HP, type DuelPlayer } from '@/lib/duel/types'
import { setFontScale } from '@/test-support/font-scale'
import { setUpNativeStyles, styleOf } from '@/test-support/native-styles'
import colors from '@/theme/colors.json'

// The default text size, not the 2 of RN's Jest preset.
beforeEach(() => setFontScale(1))

const fresh: DuelPlayer = { hp: STARTING_HP, wins: 0, multiplier: 1 }
const hurt: DuelPlayer = { hp: 70, wins: 0, multiplier: 1 }
const onARoll: DuelPlayer = { hp: STARTING_HP, wins: 2, multiplier: 3 }

interface HudProps extends Omit<MatchHudProps, 'question'> {
  readonly defeatStands?: boolean
}

/** The HUD with its question held above it, as the match screen does. */
function Hud({ defeatStands = false, ...hud }: HudProps): React.JSX.Element {
  const question = useLeaveQuestion({ over: hud.onExit === null, defeatStands })
  return <MatchHud {...hud} question={question} />
}

describe('MatchHud', () => {
  it('reads each player card as a progressbar of health out of the starting HP', async () => {
    await render(
      <Hud
        names={['You', 'Pro AI']}
        players={[hurt, fresh]}
        activePlayer={0}
        roundNumber={3}
        onExit={null}
      />,
    )

    expect(
      screen.getByRole('progressbar', {
        name: 'Your health, multiplier times 1, your turn',
      }),
    ).toHaveAccessibilityValue({
      min: 0,
      max: STARTING_HP,
      now: 70,
      text: '70 of 160 HP',
    })
    expect(
      screen.getByRole('progressbar', {
        name: 'Pro AI health, multiplier times 1',
      }),
    ).toHaveAccessibilityValue({ min: 0, max: STARTING_HP, now: STARTING_HP })
    expect(screen.getByText('70')).toBeOnTheScreen()
    expect(screen.getByText('Round 3 · VS')).toHaveAccessibleName('Round 3')
  })

  it('reads the multiplier in words and shows it as a badge', async () => {
    await render(
      <Hud
        names={['P1', 'P2']}
        players={[fresh, onARoll]}
        activePlayer={null}
        roundNumber={3}
        onExit={null}
      />,
    )

    expect(
      screen.getByRole('progressbar', {
        name: 'P2 health, multiplier times 3',
      }),
    ).toBeOnTheScreen()
    expect(screen.getByText('×3')).toBeOnTheScreen()
  })

  it('says whose turn it is, and marks only that card selected', async () => {
    await render(
      <Hud
        names={['P1', 'P2']}
        players={[fresh, fresh]}
        activePlayer={1}
        roundNumber={1}
        onExit={null}
      />,
    )

    const p1 = screen.getByRole('progressbar', {
      name: 'P1 health, multiplier times 1',
    })
    const p2 = screen.getByRole('progressbar', {
      name: 'P2 health, multiplier times 1, their turn',
    })
    expect(p1).not.toBeSelected()
    expect(p2).toBeSelected()
    // Drawn in words too, so the ring's colour isn't the only sign.
    expect(within(p2).getByText('Turn')).toBeOnTheScreen()
    expect(within(p1).queryByText('Turn')).toBeNull()
  })
})

describe('MatchHud colours', () => {
  setUpNativeStyles(
    'components/match/health-bar.tsx',
    'components/match/match-hud.tsx',
  )

  it.each([
    [STARTING_HP, colors.accent.DEFAULT],
    [48, colors.accent.DEFAULT], // exactly 30%
    [47, colors.danger.DEFAULT],
    [0, colors.danger.DEFAULT],
  ])('fills the bar at %i HP with %s', async (hp, colour) => {
    await render(<HealthBar hp={hp} maxHp={STARTING_HP} />)
    expect(styleOf(screen.getByTestId('health-fill')).backgroundColor).toBe(
      colour,
    )
  })

  it('rings only the player whose turn it is in emerald', async () => {
    await render(
      <Hud
        names={['P1', 'P2']}
        players={[fresh, fresh]}
        activePlayer={0}
        roundNumber={1}
        onExit={null}
      />,
    )
    const ring = (index: number): unknown =>
      styleOf(screen.getByTestId(`hud-player-${index}`)).borderColor
    expect(ring(0)).toBe(colors.accent.DEFAULT)
    expect(ring(1)).toBe(colors.border.DEFAULT)
  })
})

describe('MatchHud — leaving mid-match', () => {
  const button = (name: string): ReturnType<typeof screen.getByRole> =>
    screen.getByRole('button', { name })

  function renderHud(onExit: (() => void) | null): Promise<unknown> {
    return render(
      <Hud
        names={['P1', 'P2']}
        players={[fresh, fresh]}
        activePlayer={0}
        roundNumber={2}
        onExit={onExit}
      />,
    )
  }

  it('asks before it leaves', async () => {
    const onExit = jest.fn()
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockImplementation(() => undefined)
    await renderHud(onExit)

    await fireEvent.press(button('Exit'))
    expect(onExit).not.toHaveBeenCalled()
    expect(screen.getByText('Leave match?')).toBeOnTheScreen()
    expect(screen.getByText("It won't be saved.")).toBeOnTheScreen()
    expect(announce).toHaveBeenCalledWith(
      "Leave match? It won't be saved.",
      expect.anything(),
    )

    await fireEvent.press(button('Leave'))
    expect(onExit).toHaveBeenCalledTimes(1)
    announce.mockRestore()
  })

  it('says, and announces, that leaving a revived match counts as a loss', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockClear() // RN's own mock keeps its calls
      .mockImplementation(() => undefined)
    await render(
      <Hud
        names={['You', 'Pro AI']}
        players={[fresh, fresh]}
        activePlayer={0}
        roundNumber={2}
        onExit={jest.fn()}
        defeatStands
      />,
    )

    await fireEvent.press(button('Exit'))
    expect(screen.getByText('It counts as a loss.')).toBeOnTheScreen()
    expect(screen.queryByText("It won't be saved.")).toBeNull()
    expect(announce).toHaveBeenCalledTimes(1)
    expect(announce).toHaveBeenCalledWith(
      'Leave match? It counts as a loss.',
      expect.anything(),
    )
    announce.mockRestore()
  })

  it('stays on Stay, which sits where Exit was so a double tap is harmless', async () => {
    const onExit = jest.fn()
    await renderHud(onExit)
    const exit = button('Exit')

    await fireEvent.press(exit)
    expect(button('Stay')).toBe(exit)
    await fireEvent.press(exit)

    expect(button('Exit')).toBeOnTheScreen()
    expect(screen.queryByText('Leave match?')).toBeNull()
    expect(screen.getByText('Round 2 · VS')).toBeOnTheScreen()
    expect(onExit).not.toHaveBeenCalled()
  })

  it('has no Exit once the match is over, and forgets an open question', async () => {
    await renderHud(jest.fn())
    await fireEvent.press(button('Exit'))

    const hud = (onExit: (() => void) | null): React.JSX.Element => (
      <Hud
        names={['P1', 'P2']}
        players={[fresh, fresh]}
        activePlayer={null}
        roundNumber={2}
        onExit={onExit}
      />
    )
    await screen.rerender(hud(null))
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(screen.queryByText('Leave match?')).toBeNull()

    await screen.rerender(hud(jest.fn()))
    expect(button('Exit')).toBeOnTheScreen()
    expect(screen.queryByText('Leave match?')).toBeNull()
  })
})

describe('MatchHud at large text', () => {
  setUpNativeStyles(
    'components/match/border-tag.tsx',
    'components/match/match-hud.tsx',
  )

  const LARGEST_IOS_SCALE = 3.571

  async function renderAt(
    fontScale: number,
    onExit: (() => void) | null = jest.fn(),
  ): Promise<void> {
    await setFontScale(fontScale)
    await render(
      <Hud
        names={['You', 'Maestro AI']}
        players={[fresh, fresh]}
        activePlayer={0}
        roundNumber={2}
        onExit={onExit}
      />,
    )
  }
  const topRow = (): ReturnType<typeof styleOf> =>
    styleOf(screen.getByTestId('hud-top-row'))
  const card = (index: number): ReturnType<typeof styleOf> =>
    styleOf(screen.getByTestId(`hud-player-${index}`))
  const tagPosition = (): unknown => {
    const tag = screen.getByText('Turn').parent
    if (!tag) throw new Error('the Turn tag has no box')
    return styleOf(tag).position
  }

  it('shares one row between the players at the default size', async () => {
    await renderAt(1)

    expect(card(0)).toMatchObject({ flexBasis: '0%', flexGrow: 1 })
    expect(card(0).width).toBeUndefined()
    expect(tagPosition()).toBe('absolute')
    expect(screen.getByText('Round 2 · VS')).toBeOnTheScreen()
  })

  it('gives each player a full row, and the Turn tag a line of its own', async () => {
    await renderAt(LARGEST_IOS_SCALE)

    for (const index of [0, 1]) {
      expect(card(index).width).toBe('100%')
      expect(card(index).flexGrow).toBeUndefined()
    }
    expect(tagPosition()).not.toBe('absolute')
    expect(screen.getByText('Round 2')).toBeOnTheScreen()
  })

  it('keeps the top row as tall as a button once the buttons are gone', async () => {
    await renderAt(1, null)

    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(topRow().minHeight).toBe(44)
  })

  it('wraps the top row only at large text', async () => {
    await renderAt(1)
    expect(topRow().flexWrap).toBeUndefined()

    await setFontScale(LARGEST_IOS_SCALE)
    expect(topRow().flexWrap).toBe('wrap')
  })

  it('lets the multiplier drop below a name that needs the whole row', async () => {
    await renderAt(LARGEST_IOS_SCALE)

    const row = screen.getByText('Maestro AI').parent
    if (!row) throw new Error('the name has no row')
    expect(styleOf(row).flexWrap).toBe('wrap')
  })

  it.each([1, LARGEST_IOS_SCALE])(
    'never cuts a name short, at %f',
    async (fontScale) => {
      await renderAt(fontScale)

      expect(screen.getByText('Maestro AI').props.numberOfLines).toBeUndefined()
    },
  )
})
