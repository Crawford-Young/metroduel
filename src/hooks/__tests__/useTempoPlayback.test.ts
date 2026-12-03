// ported from instrumenttuner@7156e04 (Vitest -> Jest)
import { renderHook, act } from '@testing-library/react-native'
import { AudioContext } from 'react-native-audio-api'
import { useTempoPlayback } from '@/hooks/useTempoPlayback'

// Divergence: the hook imports AudioContext from react-native-audio-api, so the
// module is mocked here instead of stubbing the DOM global.
jest.mock('react-native-audio-api', () => ({ AudioContext: jest.fn() }))

let mockCurrentTime = 0
function makeMockCtx() {
  return {
    get currentTime() {
      return mockCurrentTime
    },
    state: 'running' as string,
    destination: {},
    resume: jest.fn().mockResolvedValue(undefined),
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
})
