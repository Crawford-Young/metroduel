import { renderHook } from '@testing-library/react-native'

import { useAiTurn } from '@/hooks/useAiTurn'
import { AI_TIER_PROFILES, aiAnswer, aiThinkMs } from '@/lib/duel/ai'

const fixed =
  (value: number): (() => number) =>
  () =>
    value

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

describe('useAiTurn', () => {
  it('submits the AI answer once the tier think time has passed', async () => {
    const onSubmit = jest.fn()
    const rng = fixed(0.5)
    const thinkMs = aiThinkMs('pro', rng)
    const expected = aiAnswer({ target: 150, mode: 'guess', tier: 'pro', rng })

    await renderHook(() =>
      useAiTurn({ tier: 'pro', mode: 'guess', target: 150, onSubmit, rng }),
    )

    jest.advanceTimersByTime(thinkMs - 1)
    expect(onSubmit).not.toHaveBeenCalled()
    jest.advanceTimersByTime(1)
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit).toHaveBeenCalledWith(expected)
  })

  it('uses the tap error band in tap mode', async () => {
    const onSubmit = jest.fn()
    // rng 0 -> the largest low miss: target - tapError.
    await renderHook(() =>
      useAiTurn({
        tier: 'rookie',
        mode: 'tap',
        target: 120,
        onSubmit,
        rng: fixed(0),
      }),
    )

    jest.advanceTimersByTime(AI_TIER_PROFILES.rookie.minThinkMs)
    expect(onSubmit).toHaveBeenCalledWith(
      120 - AI_TIER_PROFILES.rookie.tapError,
    )
  })

  it('never submits after unmount', async () => {
    const onSubmit = jest.fn()
    const { unmount } = await renderHook(() =>
      useAiTurn({
        tier: 'maestro',
        mode: 'tap',
        target: 90,
        onSubmit,
        rng: fixed(0),
      }),
    )

    await unmount()
    jest.advanceTimersByTime(10_000)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('submits through the latest callback without restarting the timer', async () => {
    const first = jest.fn()
    const second = jest.fn()
    const { rerender } = await renderHook(
      ({ onSubmit }: { onSubmit: (answer: number) => void }) =>
        useAiTurn({
          tier: 'maestro',
          mode: 'tap',
          target: 90,
          onSubmit,
          rng: fixed(0),
        }),
      { initialProps: { onSubmit: first } },
    )

    jest.advanceTimersByTime(AI_TIER_PROFILES.maestro.minThinkMs - 100)
    await rerender({ onSubmit: second })
    jest.advanceTimersByTime(100)

    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('defaults to Math.random', async () => {
    const onSubmit = jest.fn()
    const random = jest.spyOn(Math, 'random').mockReturnValue(0)
    await renderHook(() =>
      useAiTurn({ tier: 'maestro', mode: 'guess', target: 100, onSubmit }),
    )

    jest.advanceTimersByTime(AI_TIER_PROFILES.maestro.minThinkMs)
    expect(onSubmit).toHaveBeenCalledWith(
      100 - AI_TIER_PROFILES.maestro.guessError,
    )
    random.mockRestore()
  })
})
