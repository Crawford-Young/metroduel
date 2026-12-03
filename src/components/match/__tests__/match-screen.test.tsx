import { act, fireEvent, render, screen } from '@testing-library/react-native'

import { MatchScreen } from '@/components/match/match-screen'
import type { TempoPlayback } from '@/hooks/useTempoPlayback'
import { AI_TIER_PROFILES } from '@/lib/duel/ai'
import { emptyStats } from '@/lib/meta/stats'

// rng 0 -> every target is the bottom of the range (40 BPM) and the AI's
// answers sit at their largest low miss, clamped to 40.
const lowRng = (): number => 0

function fakePlayback(): TempoPlayback & { play: jest.Mock } {
  return { play: jest.fn() }
}

let clock = 0
/** Four taps `intervalMs` apart; the system clock only moves forward. */
async function tapFour(intervalMs: number): Promise<void> {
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

function renderScreen(
  overrides: Partial<React.ComponentProps<typeof MatchScreen>> = {},
): Promise<unknown> {
  return render(
    <MatchScreen
      stats={emptyStats()}
      onExit={jest.fn()}
      useTempoPlaybackImpl={fakePlayback}
      rng={lowRng}
      {...overrides}
    />,
  )
}

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

describe('MatchScreen — hot-seat', () => {
  it('hands the phone over before each turn and resolves the round', async () => {
    await renderScreen()
    await press(/Hot-seat/, 'radio')
    await press('Start Match')

    expect(screen.getByText("P1's turn")).toBeOnTheScreen()
    expect(screen.queryByText('Tap this tempo')).toBeNull()
    await press('Ready')
    await tapFour(1500) // 40 BPM: dead on the 40 target

    expect(screen.getByText("P2's turn")).toBeOnTheScreen()
    await press('Ready')
    await tapFour(750) // 80 BPM: 40 off

    expect(screen.getByText('Round to P1')).toBeOnTheScreen()
    expect(screen.getByText('Target 40 · P1 40 · P2 80')).toBeOnTheScreen()
    expect(screen.getByText('P2 −40 HP')).toBeOnTheScreen()
    expect(screen.getByLabelText('P2: 120 HP, multiplier ×1')).toBeOnTheScreen()

    await press('Next round')
    expect(screen.getByText("P1's turn")).toBeOnTheScreen()
    expect(screen.getByText('Round 2')).toBeOnTheScreen()
  })

  it('calls a tie when both players miss by the same amount', async () => {
    await renderScreen()
    await press(/Hot-seat/, 'radio')
    await press('Start Match')

    await press('Ready')
    await tapFour(750)
    await press('Ready')
    await tapFour(750)

    expect(screen.getByText('Tie round')).toBeOnTheScreen()
    expect(screen.getByText('No damage')).toBeOnTheScreen()
  })

  it('ends the match at 0 HP, with a rematch and an exit', async () => {
    const onExit = jest.fn()
    await renderScreen({ onExit })
    await press(/Hot-seat/, 'radio')
    await press('Start Match')

    await press('Ready')
    await tapFour(1500) // 40 BPM: exact
    await press('Ready')
    await tapFour(300) // 200 BPM: 160 off, a full health bar

    expect(screen.getByText('Match to P1')).toBeOnTheScreen()
    await press('Exit')
    expect(onExit).toHaveBeenCalledTimes(1)

    await press('Rematch')
    expect(screen.getByText("P1's turn")).toBeOnTheScreen()
    expect(screen.getByText('Round 1')).toBeOnTheScreen()
    expect(screen.getByLabelText('P2: 160 HP, multiplier ×1')).toBeOnTheScreen()
  })
})

describe('MatchScreen — solo', () => {
  it('skips the handoff and lets the AI think, then answer', async () => {
    await renderScreen()
    await press('Start Match')

    expect(screen.queryByRole('button', { name: 'Ready' })).toBeNull()
    expect(screen.getByLabelText('You: 160 HP, multiplier ×1')).toBeTruthy()
    expect(
      screen.getByLabelText('Rookie AI: 160 HP, multiplier ×1'),
    ).toBeTruthy()
    await tapFour(750) // 80 BPM

    expect(screen.getByText('Rookie AI is thinking…')).toBeOnTheScreen()
    await act(() =>
      jest.advanceTimersByTime(AI_TIER_PROFILES.rookie.minThinkMs),
    )

    // The AI's low miss clamps to 40: exact, so the round goes to the AI.
    expect(screen.getByText('Round to Rookie AI')).toBeOnTheScreen()
    expect(
      screen.getByText('Target 40 · You 80 · Rookie AI 40'),
    ).toBeOnTheScreen()
  })

  it('plays guess mode against the AI', async () => {
    const playback = fakePlayback()
    await renderScreen({ useTempoPlaybackImpl: () => playback })
    await press(/Guess the BPM/, 'radio')
    await press('Start Match')

    await press('Listen')
    expect(playback.play).toHaveBeenCalledWith(40, 8)
    await press('Submit')

    expect(screen.getByText('Rookie AI is thinking…')).toBeOnTheScreen()
    await act(() =>
      jest.advanceTimersByTime(AI_TIER_PROFILES.rookie.minThinkMs),
    )
    expect(
      screen.getByText('Target 40 · You 120 · Rookie AI 40'),
    ).toBeOnTheScreen()
  })

  it('reads its unlocked tiers from the stats it is given', async () => {
    const stats = emptyStats()
    await renderScreen({
      stats: {
        ...stats,
        tiers: { ...stats.tiers, rookie: { wins: 1, losses: 0 } },
      },
    })
    await press('Start Match')

    expect(
      screen.getByLabelText('Regular AI: 160 HP, multiplier ×1'),
    ).toBeTruthy()
  })
})
