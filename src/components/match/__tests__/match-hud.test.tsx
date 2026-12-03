import { render, screen } from '@testing-library/react-native'

import { MatchHud } from '@/components/match/match-hud'
import { STARTING_HP, type DuelPlayer } from '@/lib/duel/types'

const fresh: DuelPlayer = { hp: STARTING_HP, wins: 0, multiplier: 1 }
const hurt: DuelPlayer = { hp: 70, wins: 0, multiplier: 1 }
const onARoll: DuelPlayer = { hp: STARTING_HP, wins: 2, multiplier: 3 }

describe('MatchHud', () => {
  it('shows each player’s health as a progressbar out of the starting HP', async () => {
    await render(
      <MatchHud
        names={['You', 'Pro AI']}
        players={[hurt, fresh]}
        activePlayer={null}
        roundNumber={3}
      />,
    )

    expect(
      screen.getByRole('progressbar', { name: 'You health' }),
    ).toHaveAccessibilityValue({ min: 0, max: STARTING_HP, now: 70 })
    expect(
      screen.getByRole('progressbar', { name: 'Pro AI health' }),
    ).toHaveAccessibilityValue({ min: 0, max: STARTING_HP, now: STARTING_HP })
    expect(screen.getByText('70')).toBeOnTheScreen()
    expect(screen.getByText('Round 3')).toBeOnTheScreen()
  })

  it('badges each player’s damage multiplier', async () => {
    await render(
      <MatchHud
        names={['P1', 'P2']}
        players={[fresh, onARoll]}
        activePlayer={null}
        roundNumber={3}
      />,
    )

    expect(screen.getByLabelText('P1 multiplier ×1')).toBeOnTheScreen()
    expect(screen.getByLabelText('P2 multiplier ×3')).toBeOnTheScreen()
  })

  it('highlights only the player whose turn it is', async () => {
    await render(
      <MatchHud
        names={['P1', 'P2']}
        players={[fresh, fresh]}
        activePlayer={1}
        roundNumber={1}
      />,
    )

    expect(screen.getByTestId('hud-player-0')).not.toBeSelected()
    expect(screen.getByTestId('hud-player-1')).toBeSelected()
  })
})
