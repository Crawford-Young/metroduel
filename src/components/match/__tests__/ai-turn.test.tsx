import { act, render, screen } from '@testing-library/react-native'

import { AiTurn } from '@/components/match/ai-turn'
import { AI_TIER_PROFILES } from '@/lib/duel/ai'

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

describe('AiTurn', () => {
  it('shows the AI thinking, then submits its answer', async () => {
    const onSubmit = jest.fn()
    await render(
      <AiTurn
        tier="pro"
        mode="tap"
        target={120}
        onSubmit={onSubmit}
        rng={() => 0}
      />,
    )

    expect(screen.getByText('Pro AI is thinking…')).toBeOnTheScreen()
    expect(onSubmit).not.toHaveBeenCalled()

    await act(() => jest.advanceTimersByTime(AI_TIER_PROFILES.pro.minThinkMs))

    // rng 0 -> the AI's largest low miss in tap mode.
    expect(onSubmit).toHaveBeenCalledWith(120 - AI_TIER_PROFILES.pro.tapError)
  })
})
