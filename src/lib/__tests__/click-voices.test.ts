import type { BaseAudioContext } from 'react-native-audio-api'

import { CLICK_DURATION_SEC, scheduleClick } from '@/lib/audio/click'
import {
  CLICK_VOICE_IDS,
  CLICK_VOICES,
  clickSamples,
  type SynthVoiceId,
} from '@/lib/audio/voices'

jest.mock('@/lib/audio/click', () => ({
  CLICK_DURATION_SEC: 0.05,
  scheduleClick: jest.fn(),
}))

const RATE = 48_000
const SYNTH: readonly SynthVoiceId[] = ['wood', 'tick', 'beep']

function mockContext() {
  const sources: {
    buffer: unknown
    connect: jest.Mock
    start: jest.Mock
  }[] = []
  const ctx = {
    sampleRate: RATE,
    destination: {},
    createBuffer: jest.fn((_channels: number, length: number) => ({
      length,
      copyToChannel: jest.fn(),
    })),
    createBufferSource: jest.fn(() => {
      const source = { buffer: null, connect: jest.fn(), start: jest.fn() }
      sources.push(source)
      return source
    }),
  }
  return { ctx: ctx as unknown as BaseAudioContext, mocks: ctx, sources }
}

const peak = (samples: Float32Array): number =>
  samples.reduce((most, s) => Math.max(most, Math.abs(s)), 0)

describe('click voices', () => {
  it('offers today and three others, today first', () => {
    expect(CLICK_VOICE_IDS).toEqual(['today', 'wood', 'tick', 'beep'])
    expect(CLICK_VOICE_IDS.map((id) => CLICK_VOICES[id].label)).toEqual([
      "Today's",
      'Wood block',
      'Soft tick',
      'Bright beep',
    ])
  })

  it('leaves today’s click to the code that always played it', () => {
    const { ctx } = mockContext()
    CLICK_VOICES.today.schedule(ctx, 2, true)
    expect(scheduleClick).toHaveBeenCalledWith(ctx, 2, true)
    expect(CLICK_VOICES.today.durationSec).toBe(CLICK_DURATION_SEC)
  })

  describe.each(SYNTH)('%s', (id) => {
    it.each([true, false])(
      'is the same samples every time, within full scale (accent %s)',
      (accent) => {
        const random = jest.spyOn(Math, 'random')
        const first = clickSamples(id, accent, RATE)
        expect(clickSamples(id, accent, RATE)).toEqual(first)
        expect(random).not.toHaveBeenCalled()
        random.mockRestore()
        expect(first).toHaveLength(
          Math.round(CLICK_VOICES[id].durationSec * RATE),
        )
        expect(peak(first)).toBeGreaterThan(0.1)
        expect(peak(first)).toBeLessThanOrEqual(1)
        // Ends in silence, so cutting the buffer there is not heard.
        expect(Math.abs(first[first.length - 1])).toBeLessThan(0.005)
      },
    )

    it('has its own sound for the first beat', () => {
      expect(clickSamples(id, true, RATE)).not.toEqual(
        clickSamples(id, false, RATE),
      )
    })

    it('plays its samples from a buffer at the given time', () => {
      const { ctx, mocks, sources } = mockContext()
      CLICK_VOICES[id].schedule(ctx, 3, true)
      const [source] = sources
      const buffer = mocks.createBuffer.mock.results[0].value
      expect(mocks.createBuffer).toHaveBeenCalledWith(
        1,
        Math.round(CLICK_VOICES[id].durationSec * RATE),
        RATE,
      )
      expect(buffer.copyToChannel).toHaveBeenCalledWith(
        clickSamples(id, true, RATE),
        0,
      )
      expect(source.buffer).toBe(buffer)
      expect(source.connect).toHaveBeenCalledWith(ctx.destination)
      expect(source.start).toHaveBeenCalledWith(3)
    })

    it('builds each beat once per context', () => {
      const { ctx, mocks, sources } = mockContext()
      CLICK_VOICES[id].schedule(ctx, 0, true)
      CLICK_VOICES[id].schedule(ctx, 1, false)
      CLICK_VOICES[id].schedule(ctx, 2, false)
      expect(mocks.createBuffer).toHaveBeenCalledTimes(2)
      expect(sources[2].buffer).toBe(sources[1].buffer)
      expect(sources[2].buffer).not.toBe(sources[0].buffer)

      const other = mockContext()
      CLICK_VOICES[id].schedule(other.ctx, 0, true)
      expect(other.mocks.createBuffer).toHaveBeenCalledTimes(1)
    })
  })
})
