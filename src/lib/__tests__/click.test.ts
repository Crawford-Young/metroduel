import type { BaseAudioContext } from 'react-native-audio-api'

import { scheduleClick } from '@/lib/audio/click'

interface MockNodes {
  readonly ctx: BaseAudioContext
  readonly osc: {
    frequency: { value: number }
    start: jest.Mock
    stop: jest.Mock
  }
  readonly gain: {
    setValueAtTime: jest.Mock
    exponentialRampToValueAtTime: jest.Mock
  }
}

function mockNodes(): MockNodes {
  const osc = {
    frequency: { value: 0 },
    connect: jest.fn(),
    start: jest.fn(),
    stop: jest.fn(),
  }
  const gain = {
    setValueAtTime: jest.fn(),
    exponentialRampToValueAtTime: jest.fn(),
  }
  const ctx = {
    destination: {},
    createOscillator: () => osc,
    createGain: () => ({ gain, connect: jest.fn() }),
  } as unknown as BaseAudioContext
  return { ctx, osc, gain }
}

describe('scheduleClick', () => {
  it('plays a loud high click for an accent, for 50 ms', () => {
    const { ctx, osc, gain } = mockNodes()
    scheduleClick(ctx, 1, true)
    expect(osc.frequency.value).toBe(1200)
    expect(gain.setValueAtTime).toHaveBeenCalledWith(1.0, 1)
    expect(gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(0.001, 1.05)
    expect(osc.start).toHaveBeenCalledWith(1)
    expect(osc.stop).toHaveBeenCalledWith(1.05)
  })

  it('plays a softer low click otherwise', () => {
    const { ctx, osc, gain } = mockNodes()
    scheduleClick(ctx, 0, false)
    expect(osc.frequency.value).toBe(800)
    expect(gain.setValueAtTime).toHaveBeenCalledWith(0.5, 0)
  })
})
