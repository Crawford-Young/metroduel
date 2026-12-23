import { renderHook } from '@testing-library/react-native'

import { withSoundGate } from '@/hooks/useSoundGatedPlayback'
import type { TempoPlayback } from '@/hooks/useTempoPlayback'

describe('withSoundGate', () => {
  it('plays through while sound is on', async () => {
    const play = jest.fn()
    const useGated = withSoundGate(
      (): TempoPlayback => ({ play }),
      () => true,
    )
    const { result } = await renderHook(() => useGated())

    result.current.play(120, 8)

    expect(play).toHaveBeenCalledWith(120, 8)
  })

  it('stays silent while sound is off', async () => {
    const play = jest.fn()
    const useGated = withSoundGate(
      (): TempoPlayback => ({ play }),
      () => false,
    )
    const { result } = await renderHook(() => useGated())

    result.current.play(120, 8)

    expect(play).not.toHaveBeenCalled()
  })

  it('reports what really played: nothing while sound is off', async () => {
    let soundOn = true
    const useGated = withSoundGate(
      (): TempoPlayback => ({ play: async () => true }),
      () => soundOn,
    )
    const { result, rerender } = await renderHook(() => useGated())
    await expect(result.current.play(90, 8)).resolves.toBe(true)

    soundOn = false
    await rerender({})
    await expect(result.current.play(90, 8)).resolves.toBe(false)
  })

  it('follows the setting when it changes between renders', async () => {
    const play = jest.fn()
    let soundOn = false
    const useGated = withSoundGate(
      (): TempoPlayback => ({ play }),
      () => soundOn,
    )
    const { result, rerender } = await renderHook(() => useGated())
    result.current.play(90, 8)
    expect(play).not.toHaveBeenCalled()

    soundOn = true
    await rerender({})
    result.current.play(90, 8)

    expect(play).toHaveBeenCalledTimes(1)
  })
})
