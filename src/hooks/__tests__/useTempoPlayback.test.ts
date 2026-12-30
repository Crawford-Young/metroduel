// ported from instrumenttuner@7156e04 (Vitest -> Jest)
import { StrictMode, useLayoutEffect } from 'react'
import { renderHook, act } from '@testing-library/react-native'
import {
  AudioContext,
  AudioManager,
  type ContextState,
} from 'react-native-audio-api'
import { useClickVoice } from '@/hooks/useClickVoice'
import { useTempoPlayback } from '@/hooks/useTempoPlayback'
import { CLICK_VOICES } from '@/lib/audio/voices'
import {
  CLICK_AUDIO_SESSION,
  resetClickSessionForTests,
} from '@/lib/audio/session'

// Divergence: the hook imports AudioContext from react-native-audio-api, so the
// module is mocked here instead of stubbing the DOM global.
jest.mock('react-native-audio-api', () => ({
  AudioContext: jest.fn(),
  AudioManager: {
    setSystemOptions: jest.fn(),
    setAudioSessionActivity: jest.fn().mockResolvedValue(undefined),
  },
}))

let mockCurrentTime = 0
let currentTimeReads = 0
function makeMockCtx() {
  return {
    get currentTime() {
      currentTimeReads += 1
      return mockCurrentTime
    },
    state: 'running' as ContextState,
    destination: {},
    resume: jest.fn().mockResolvedValue(undefined),
    close: jest.fn().mockResolvedValue(undefined),
    createOscillator: jest.fn(() => ({
      frequency: { value: 0 },
      connect: jest.fn(),
      start: jest.fn(),
      stop: jest.fn(),
    })),
    createGain: jest.fn(() => ({
      gain: {
        setValueAtTime: jest.fn(),
        exponentialRampToValueAtTime: jest.fn(),
      },
      connect: jest.fn(),
    })),
  }
}
let mockCtx: ReturnType<typeof makeMockCtx>

beforeEach(() => {
  jest.useFakeTimers()
  resetClickSessionForTests()
  mockCurrentTime = 0
  currentTimeReads = 0
  mockCtx = makeMockCtx()
  jest.mocked(AudioContext).mockImplementation(function () {
    return mockCtx as unknown as AudioContext
  })
})
afterEach(() => {
  jest.useRealTimers()
  jest.mocked(AudioContext).mockReset()
  jest.mocked(AudioManager.setSystemOptions).mockClear()
  jest.mocked(AudioManager.setAudioSessionActivity).mockClear()
})

describe('useTempoPlayback', () => {
  it('play schedules `beats` clicks at the given bpm', async () => {
    const { result } = await renderHook(() => useTempoPlayback())
    await act(() => result.current.play(120, 8))
    expect(mockCtx.createOscillator).toHaveBeenCalledTimes(8)
  })

  it('resumes a suspended context', async () => {
    mockCtx.state = 'suspended'
    const { result } = await renderHook(() => useTempoPlayback())
    await act(() => result.current.play(120, 4))
    expect(mockCtx.resume).toHaveBeenCalled()
  })

  // MetroDuel addition: after an iOS interruption the state can be stale.
  it('resumes a context that says it is running', async () => {
    const { result } = await renderHook(() => useTempoPlayback())
    await act(() => result.current.play(120, 4))
    expect(mockCtx.resume).toHaveBeenCalledTimes(1)
  })

  it('reports whether it played, and leaves no clicks behind if refused', async () => {
    mockCtx.resume.mockRejectedValueOnce(new Error('driver failed'))
    const { result } = await renderHook(() => useTempoPlayback())
    let played: boolean | undefined
    await act(async () => {
      played = await result.current.play(120, 4)
    })
    expect(played).toBe(false)
    expect(mockCtx.createOscillator).not.toHaveBeenCalled()

    await act(async () => {
      played = await result.current.play(120, 4)
    })
    expect(played).toBe(true)
    expect(mockCtx.createOscillator).toHaveBeenCalledTimes(4)
  })

  it('schedules nothing when it unmounts while resuming', async () => {
    let finishResume: () => void = () => undefined
    mockCtx.resume.mockReturnValueOnce(
      new Promise<undefined>((resolve) => {
        finishResume = () => resolve(undefined)
      }),
    )
    const { result, unmount } = await renderHook(() => useTempoPlayback())
    let playing: Promise<boolean> | undefined
    await act(async () => {
      playing = result.current.play(120, 4)
    })
    await act(() => unmount())
    finishResume()
    await expect(playing).resolves.toBe(false)
    expect(mockCtx.createOscillator).not.toHaveBeenCalled()
  })

  it('reuses the AudioContext across plays', async () => {
    const { result } = await renderHook(() => useTempoPlayback())
    await act(() => result.current.play(120, 4))
    const calls = jest.mocked(AudioContext).mock.calls.length
    mockCurrentTime = 2
    await act(() => result.current.play(100, 4))
    expect(jest.mocked(AudioContext).mock.calls.length).toBe(calls)
  })

  // MetroDuel additions: the web suite only counted oscillators.
  it('spaces clicks one beat apart from now, accenting only the first', async () => {
    mockCurrentTime = 2
    const { result } = await renderHook(() => useTempoPlayback())
    await act(() => result.current.play(120, 3))
    const oscillators = mockCtx.createOscillator.mock.results.map(
      (r) => r.value,
    )
    expect(oscillators.map((o) => o.start.mock.calls[0][0])).toEqual([
      2, 2.5, 3,
    ])
    expect(oscillators.map((o) => o.frequency.value)).toEqual([1200, 800, 800])
  })

  it('derives the click interval from bpm', async () => {
    const { result } = await renderHook(() => useTempoPlayback())
    await act(() => result.current.play(90, 3))
    const starts = mockCtx.createOscillator.mock.results.map(
      (r) => r.value.start.mock.calls[0][0] as number,
    )
    expect(starts[1]).toBeCloseTo(60 / 90)
    expect(starts[2]).toBeCloseTo(120 / 90)
  })

  it('applies the click audio-session policy before opening a context', async () => {
    const { result } = await renderHook(() => useTempoPlayback())
    await act(() => result.current.play(120, 1))
    expect(AudioManager.setSystemOptions).toHaveBeenCalledWith({
      ios: CLICK_AUDIO_SESSION,
    })
    const configured = jest.mocked(AudioManager.setSystemOptions).mock
      .invocationCallOrder[0]
    const opened = jest.mocked(AudioContext).mock.invocationCallOrder[0]
    expect(configured).toBeLessThan(opened)
  })

  it('replaces a closed context instead of reusing it', async () => {
    const { result } = await renderHook(() => useTempoPlayback())
    await act(() => result.current.play(120, 1))
    mockCtx.state = 'closed'
    const closed = mockCtx
    mockCtx = makeMockCtx()
    await act(() => result.current.play(120, 1))
    expect(AudioContext).toHaveBeenCalledTimes(2)
    expect(closed.createOscillator).toHaveBeenCalledTimes(1)
    expect(mockCtx.createOscillator).toHaveBeenCalledTimes(1)
  })

  it('closes the context on unmount and tolerates close/resume failures', async () => {
    mockCtx.state = 'suspended'
    mockCtx.resume.mockRejectedValueOnce(new Error('driver failed'))
    mockCtx.close.mockRejectedValueOnce(new Error('native close failed'))
    const { result, unmount } = await renderHook(() => useTempoPlayback())
    await act(() => result.current.play(90, 1))
    await act(() => unmount())
    expect(mockCtx.close).toHaveBeenCalledTimes(1)
    // Whatever made close() fail, nothing else will ever close this context:
    // the holder still releases rather than pinning the session active for
    // good.
    expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledWith(false)
  })

  it('releases the audio session once the context has closed', async () => {
    const { result, unmount } = await renderHook(() => useTempoPlayback())
    await act(() => result.current.play(120, 1))
    await act(() => unmount())
    expect(mockCtx.close).toHaveBeenCalledTimes(1)
    expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledWith(false)
    expect(mockCtx.close.mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(AudioManager.setAudioSessionActivity).mock
        .invocationCallOrder[0],
    )
  })

  it('does nothing on unmount if it never played', async () => {
    const { unmount } = await renderHook(() => useTempoPlayback())
    await act(() => unmount())
    expect(AudioContext).not.toHaveBeenCalled()
    expect(AudioManager.setAudioSessionActivity).not.toHaveBeenCalled()
  })

  // MetroDuel additions (#38): the session is process-global, so hook
  // instances share it through one ref-counted owner.
  it('keeps the session active while another instance still holds it', async () => {
    const contexts: ReturnType<typeof makeMockCtx>[] = []
    jest.mocked(AudioContext).mockImplementation(function () {
      const ctx = makeMockCtx()
      contexts.push(ctx)
      return ctx as unknown as AudioContext
    })
    const first = await renderHook(() => useTempoPlayback())
    const second = await renderHook(() => useTempoPlayback())
    await act(() => first.result.current.play(120, 1))
    await act(() => second.result.current.play(120, 1))

    await act(() => first.unmount())
    expect(contexts[0].close).toHaveBeenCalledTimes(1)
    expect(AudioManager.setAudioSessionActivity).not.toHaveBeenCalled()

    await act(() => second.unmount())
    expect(contexts[1].close).toHaveBeenCalledTimes(1)
    expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledTimes(1)
    expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledWith(false)
  })

  it('does not let a closing instance deactivate a newer one that started meanwhile', async () => {
    // A stack replace: the old screen's cleanup starts closing its context,
    // then the new screen auto-plays before that close has finished.
    let finishClose: () => void = () => undefined
    const closing = makeMockCtx()
    closing.close.mockReturnValueOnce(
      new Promise<undefined>((resolve) => {
        finishClose = () => resolve(undefined)
      }),
    )
    mockCtx = closing
    const old = await renderHook(() => useTempoPlayback())
    await act(() => old.result.current.play(120, 1))
    await act(() => old.unmount())

    mockCtx = makeMockCtx()
    const next = await renderHook(() => useTempoPlayback())
    await act(() => next.result.current.play(120, 4))
    await act(async () => finishClose())

    expect(closing.close).toHaveBeenCalledTimes(1)
    expect(AudioManager.setAudioSessionActivity).not.toHaveBeenCalled()

    await act(() => next.unmount())
    expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledTimes(1)
  })

  it('ignores play() after unmount: no context, no session', async () => {
    const { result, unmount } = await renderHook(() => useTempoPlayback())
    const stalePlay = result.current.play
    await act(() => unmount())

    stalePlay(120, 4)

    expect(AudioContext).not.toHaveBeenCalled()
    expect(AudioManager.setSystemOptions).not.toHaveBeenCalled()
    expect(AudioManager.setAudioSessionActivity).not.toHaveBeenCalled()
  })

  it('reads currentTime once per play and schedules every beat from it', async () => {
    mockCurrentTime = 2
    const tick = 0.003
    Object.defineProperty(mockCtx, 'currentTime', {
      get() {
        currentTimeReads += 1
        // The clock advances a render quantum between reads.
        return mockCurrentTime + (currentTimeReads - 1) * tick
      },
    })
    const { result } = await renderHook(() => useTempoPlayback())
    await act(() => result.current.play(120, 4))
    expect(currentTimeReads).toBe(1)
    const starts = mockCtx.createOscillator.mock.results.map(
      (r) => r.value.start.mock.calls[0][0] as number,
    )
    expect(starts).toEqual([2, 2.5, 3, 3.5])
  })

  it('plays from a layout effect, before its own mount effect has run', async () => {
    await renderHook(() => {
      const { play } = useTempoPlayback()
      useLayoutEffect(() => {
        void play(120, 4)
      }, [play])
    })
    expect(mockCtx.createOscillator).toHaveBeenCalledTimes(4)
  })

  it('still plays after React re-runs its mount effect', async () => {
    const { result } = await renderHook(() => useTempoPlayback(), {
      wrapper: StrictMode,
    })
    await act(() => result.current.play(120, 4))
    expect(mockCtx.createOscillator).toHaveBeenCalledTimes(4)
  })

  it('stays silent when the context fails to open, and can try again', async () => {
    jest.mocked(AudioContext).mockImplementationOnce(function () {
      throw new Error('engine unavailable')
    })
    const { result, unmount } = await renderHook(() => useTempoPlayback())
    expect(() => result.current.play(120, 1)).not.toThrow()
    // The failed claim was dropped, so the session is not left held.
    expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledTimes(1)

    // The next open re-applies the policy, as only the first holder does.
    await act(() => result.current.play(120, 1))
    expect(AudioManager.setSystemOptions).toHaveBeenCalledTimes(2)
    expect(mockCtx.createOscillator).toHaveBeenCalledTimes(1)

    await act(() => unmount())
    expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledTimes(2)
  })

  it('drops its claim once when a closed context cannot be replaced', async () => {
    const other = await renderHook(() => useTempoPlayback())
    await act(() => other.result.current.play(120, 1))
    mockCtx = makeMockCtx()
    const { result, unmount } = await renderHook(() => useTempoPlayback())
    await act(() => result.current.play(120, 1))
    mockCtx.state = 'closed'
    jest.mocked(AudioContext).mockImplementationOnce(function () {
      throw new Error('engine unavailable')
    })
    expect(() => result.current.play(120, 1)).not.toThrow()

    // A second release here would take the other instance's claim with it.
    await act(() => unmount())
    expect(AudioManager.setAudioSessionActivity).not.toHaveBeenCalled()
    await act(() => other.unmount())
    expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledTimes(1)
  })

  // Stopping the engine (a call, Siri) stops the context's clock too, and the
  // clicks still queued would sound as soon as it resumed.
  describe('when the last clicks have not all sounded', () => {
    async function playCutShort() {
      const hook = await renderHook(() => useTempoPlayback())
      await act(() => hook.result.current.play(120, 8))
      mockCurrentTime = 1
      const stopped = mockCtx
      mockCtx = makeMockCtx()
      return { ...hook, stopped }
    }

    it('closes that context and plays on a fresh one', async () => {
      const { result, stopped } = await playCutShort()
      stopped.close.mockRejectedValueOnce(new Error('native close failed'))
      let played: boolean | undefined
      await act(async () => {
        played = await result.current.play(120, 8)
      })
      expect(played).toBe(true)
      expect(stopped.close).toHaveBeenCalledTimes(1)
      expect(stopped.resume).toHaveBeenCalledTimes(1)
      expect(stopped.createOscillator).toHaveBeenCalledTimes(8)
      expect(mockCtx.createOscillator).toHaveBeenCalledTimes(8)
      expect(AudioManager.setSystemOptions).toHaveBeenCalledTimes(1)
      expect(AudioManager.setAudioSessionActivity).not.toHaveBeenCalled()
    })

    it('counts a last click cut off part-way', async () => {
      const { result } = await playCutShort()
      mockCurrentTime = 3.52
      await act(() => result.current.play(120, 8))
      expect(AudioContext).toHaveBeenCalledTimes(2)
    })

    it('keeps the fresh context when its first play is refused', async () => {
      const { result } = await playCutShort()
      mockCtx.resume.mockRejectedValueOnce(new Error('driver failed'))
      await act(() => result.current.play(120, 8))
      await act(() => result.current.play(120, 8))
      expect(AudioContext).toHaveBeenCalledTimes(2)
      expect(mockCtx.createOscillator).toHaveBeenCalledTimes(8)
    })

    it('releases the session on unmount only once both contexts have closed', async () => {
      const { result, unmount, stopped } = await playCutShort()
      let finishClose: () => void = () => undefined
      stopped.close.mockReturnValueOnce(
        new Promise<undefined>((resolve) => {
          finishClose = () => resolve(undefined)
        }),
      )
      await act(() => result.current.play(120, 8))
      await act(() => unmount())
      expect(mockCtx.close).toHaveBeenCalledTimes(1)
      expect(AudioManager.setAudioSessionActivity).not.toHaveBeenCalled()

      await act(async () => finishClose())
      expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledTimes(1)
    })

    it('releases the session once if no fresh context opens', async () => {
      const { result, unmount, stopped } = await playCutShort()
      jest.mocked(AudioContext).mockImplementationOnce(function () {
        throw new Error('engine unavailable')
      })
      let played: boolean | undefined
      await act(async () => {
        played = await result.current.play(120, 8)
      })
      expect(played).toBe(false)
      expect(stopped.close).toHaveBeenCalledTimes(1)
      await act(() => unmount())
      expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledTimes(1)
    })

    // Listen comes back 8 beats after its start; 200 BPM is the tightest.
    it.each([60, 120, 200])(
      'keeps the context for a replay straight after a full listen at %i BPM',
      async (bpm) => {
        mockCurrentTime = 5
        const { result } = await renderHook(() => useTempoPlayback())
        await act(() => result.current.play(bpm, 8))
        mockCurrentTime = 5 + 8 * (60 / bpm)
        await act(() => result.current.play(bpm, 8))
        expect(AudioContext).toHaveBeenCalledTimes(1)
        expect(mockCtx.close).not.toHaveBeenCalled()
      },
    )
  })

  // #49: completing a deactivation pauses the shared engine, so a context
  // started while one is pending would go mute.
  describe('while the previous screen is still deactivating the session', () => {
    let finishDeactivation: () => void
    let failDeactivation: (error: Error) => void

    beforeEach(async () => {
      jest.mocked(AudioManager.setAudioSessionActivity).mockReturnValueOnce(
        new Promise<void>((resolve, reject) => {
          finishDeactivation = resolve
          failDeactivation = reject
        }),
      )
      const previous = await renderHook(() => useTempoPlayback())
      await act(() => previous.result.current.play(120, 1))
      await act(() => previous.unmount())
      expect(AudioManager.setAudioSessionActivity).toHaveBeenCalledTimes(1)

      mockCtx = makeMockCtx()
      mockCtx.state = 'suspended'
    })

    it('waits, then schedules every beat from one clock read', async () => {
      const { result } = await renderHook(() => useTempoPlayback())
      await act(async () => void result.current.play(120, 3))
      // Scheduling alone starts the native driver, so neither may happen yet.
      expect(mockCtx.resume).not.toHaveBeenCalled()
      expect(mockCtx.createOscillator).not.toHaveBeenCalled()

      mockCurrentTime = 5
      currentTimeReads = 0
      await act(async () => finishDeactivation())
      expect(mockCtx.resume).toHaveBeenCalledTimes(1)
      expect(currentTimeReads).toBe(1)
      const starts = mockCtx.createOscillator.mock.results.map(
        (r) => r.value.start.mock.calls[0][0] as number,
      )
      expect(starts).toEqual([5, 5.5, 6])
    })

    it('still plays when the deactivation fails', async () => {
      const { result } = await renderHook(() => useTempoPlayback())
      await act(async () => void result.current.play(120, 3))
      await act(async () => failDeactivation(new Error('session busy')))
      expect(mockCtx.createOscillator).toHaveBeenCalledTimes(3)
    })

    it('drops a waiting play when its screen unmounts first', async () => {
      const { result, unmount } = await renderHook(() => useTempoPlayback())
      await act(async () => void result.current.play(120, 3))
      await act(() => unmount())
      await act(async () => finishDeactivation())
      expect(mockCtx.close).toHaveBeenCalledTimes(1)
      expect(mockCtx.resume).not.toHaveBeenCalled()
      expect(mockCtx.createOscillator).not.toHaveBeenCalled()
    })
  })
})

// The click-choice build swaps the sound; every other build keeps today's.
describe('the chosen click voice', () => {
  afterEach(() => {
    useClickVoice.setState(useClickVoice.getInitialState(), true)
    jest.restoreAllMocks()
  })

  it('is today’s until one is picked', () => {
    expect(useClickVoice.getState().voice).toBe('today')
  })

  it('schedules every beat, the first accented', async () => {
    const schedule = jest
      .spyOn(CLICK_VOICES.beep, 'schedule')
      .mockImplementation(() => undefined)
    const { result } = await renderHook(() => useTempoPlayback())
    useClickVoice.getState().pick('beep')
    await act(() => result.current.play(120, 3))
    expect(schedule.mock.calls).toEqual([
      [mockCtx, 0, true],
      [mockCtx, 0.5, false],
      [mockCtx, 1, false],
    ])
    expect(mockCtx.createOscillator).not.toHaveBeenCalled()
  })

  it('counts a longer voice as cut off until its own end', async () => {
    jest
      .spyOn(CLICK_VOICES.beep, 'schedule')
      .mockImplementation(() => undefined)
    useClickVoice.getState().pick('beep')
    const { result } = await renderHook(() => useTempoPlayback())
    await act(() => result.current.play(120, 1))
    // Past today's 50 ms, still inside the beep.
    mockCurrentTime = (0.05 + CLICK_VOICES.beep.durationSec) / 2
    await act(() => result.current.play(120, 1))
    expect(mockCtx.close).toHaveBeenCalledTimes(1)
  })
})
