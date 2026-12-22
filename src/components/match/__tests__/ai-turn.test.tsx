import { act, render, screen } from '@testing-library/react-native'
import { AccessibilityInfo } from 'react-native'

import { AiTurn } from '@/components/match/ai-turn'
import { AI_TIER_PROFILES } from '@/lib/duel/ai'

const reduceMotion = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled')

beforeEach(() => {
  jest.useFakeTimers()
  reduceMotion.mockResolvedValue(false)
})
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

    expect(
      screen.getByRole('header', { name: 'Pro AI is thinking…' }),
    ).toBeOnTheScreen()
    expect(onSubmit).not.toHaveBeenCalled()

    await act(() => jest.advanceTimersByTime(AI_TIER_PROFILES.pro.minThinkMs))

    // rng 0 -> the AI's largest low miss in tap mode.
    expect(onSubmit).toHaveBeenCalledWith(120 - AI_TIER_PROFILES.pro.tapError)
  })

  it("tells VoiceOver it is the AI's turn", async () => {
    const say = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockClear() // RN's own mock keeps its calls
      .mockImplementation(() => undefined)
    await render(
      <AiTurn tier="pro" mode="tap" target={120} onSubmit={jest.fn()} />,
    )
    expect(say).toHaveBeenCalledTimes(1)
    expect(say).toHaveBeenCalledWith('Pro AI is thinking…', { queue: true })
    say.mockRestore()
  })

  it.each([
    ['pulses four pips in turn', false, 4],
    ['shows four still pips with Reduce Motion on', true, 0],
  ])('%s', async (_name, reduced, pulsing) => {
    reduceMotion.mockResolvedValue(reduced)
    await render(
      <AiTurn tier="pro" mode="tap" target={120} onSubmit={jest.fn()} />,
    )
    const pips = screen.getAllByTestId('beat-pip')
    expect(pips).toHaveLength(4)
    // Empty rings either way: a filled one would flash before the setting is
    // known.
    for (const pip of pips) {
      expect(pip.props.className).not.toContain('bg-accent')
    }
    expect(screen.queryAllByTestId('pip-pulse')).toHaveLength(pulsing)
  })

  it('neither answers nor keeps a timer going once it is gone', async () => {
    const onSubmit = jest.fn()
    const { unmount } = await render(
      <AiTurn tier="pro" mode="tap" target={120} onSubmit={onSubmit} />,
    )
    await unmount()
    // React and Reanimated each clear up on a last one-shot timer.
    jest.runOnlyPendingTimers()
    expect(jest.getTimerCount()).toBe(0)
    expect(onSubmit).not.toHaveBeenCalled()
  })
})
