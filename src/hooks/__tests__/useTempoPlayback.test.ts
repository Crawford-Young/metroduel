// ported from instrumenttuner@7156e04 (Vitest -> Jest)
import { renderHook, act } from '@testing-library/react-native'
import {
  AudioContext,
  AudioManager,
  type ContextState,
} from 'react-native-audio-api'
import { useTempoPlayback } from '@/hooks/useTempoPlayback'
import { CLICK_AUDIO_SESSION } from '@/lib/audio/session'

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
function makeMockCtx() {
  return {
    get currentTime() {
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
  mockCurrentTime = 0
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

  it('reuses the AudioContext across plays', async () => {
    const { result } = await renderHook(() => useTempoPlayback())
    await act(() => result.current.play(120, 4))
    const calls = jest.mocked(AudioContext).mock.calls.length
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
    mockCtx.close.mockRejectedValueOnce(new Error('already closed'))
    const { result, unmount } = await renderHook(() => useTempoPlayback())
    await act(() => result.current.play(90, 1))
    await act(() => unmount())
    expect(mockCtx.close).toHaveBeenCalledTimes(1)
    // close() rejected, so the session is left alone.
    expect(AudioManager.setAudioSessionActivity).not.toHaveBeenCalled()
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
  })
})
