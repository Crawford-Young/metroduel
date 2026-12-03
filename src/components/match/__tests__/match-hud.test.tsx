import { render, screen } from '@testing-library/react-native'

import { MatchHud } from '@/components/match/match-hud'
import { STARTING_HP, type DuelPlayer } from '@/lib/duel/types'

const fresh: DuelPlayer = { hp: STARTING_HP, wins: 0, multiplier: 1 }
const hurt: DuelPlayer = { hp: 70, wins: 0, multiplier: 1 }
const onARoll: DuelPlayer = { hp: STARTING_HP, wins: 2, multiplier: 3 }

describe('MatchHud', () => {
  it('reads each player card as a progressbar of health out of the starting HP', async () => {
    await render(
      <MatchHud
        names={['You', 'Pro AI']}
        players={[hurt, fresh]}
        activePlayer={null}
        roundNumber={3}
      />,
    )

    expect(
      screen.getByRole('progressbar', {
        name: 'You health, multiplier times 1',
      }),
    ).toHaveAccessibilityValue({ min: 0, max: STARTING_HP, now: 70 })
    expect(
      screen.getByRole('progressbar', {
        name: 'Pro AI health, multiplier times 1',
      }),
    ).toHaveAccessibilityValue({ min: 0, max: STARTING_HP, now: STARTING_HP })
    expect(screen.getByText('70')).toBeOnTheScreen()
    expect(screen.getByText('Round 3')).toBeOnTheScreen()
  })

  it('reads the multiplier in words and shows it as a badge', async () => {
    await render(
      <MatchHud
        names={['P1', 'P2']}
        players={[fresh, onARoll]}
        activePlayer={null}
        roundNumber={3}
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
      <MatchHud
        names={['P1', 'P2']}
        players={[fresh, fresh]}
        activePlayer={1}
        roundNumber={1}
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
  })
})
