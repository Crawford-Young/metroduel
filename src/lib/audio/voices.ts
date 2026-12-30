// The click voices the owner is choosing between. The three new ones are worked
// out sample by sample and played from a buffer, so the browser that measures
// them (tools/clicks) and the iPhone play the very same sound.
import type { AudioBuffer, BaseAudioContext } from 'react-native-audio-api'

import { CLICK_DURATION_SEC, scheduleClick } from '@/lib/audio/click'

export type SynthVoiceId = 'wood' | 'tick' | 'beep'
export type ClickVoiceId = 'today' | SynthVoiceId

export interface ClickVoice {
  readonly label: string
  /** How long one click sounds, so a player knows when the last one ends. */
  readonly durationSec: number
  readonly schedule: (
    ctx: BaseAudioContext,
    time: number,
    isAccent: boolean,
  ) => void
}

interface Recipe {
  readonly durationSec: number
  /** Peak levels that match today's loudness; tools/clicks checks them. */
  readonly level: { readonly accent: number; readonly plain: number }
  /** The sound at any scale, one sample per call, in time order. */
  readonly wave: (
    isAccent: boolean,
    sampleRate: number,
  ) => (timeSec: number) => number
}

const TAU = 2 * Math.PI
/** Every voice is faded to nothing over its last moments. */
const FADE_SEC = 0.004

/** A short hollow knock: two partials that are not harmonics of each other. */
const WOOD: Recipe = {
  durationSec: 0.07,
  level: { accent: 0.944, plain: 0.466 },
  wave: (isAccent) => {
    const low = isAccent ? 1000 : 720
    const high = low * 2.57
    return (t) =>
      Math.sin(TAU * low * t) * Math.exp(-t / 0.014) +
      0.6 * Math.sin(TAU * high * t) * Math.exp(-t / 0.006)
  },
}

/** Numbers in [-1, 1) that are the same on every run (mulberry32). */
function seededNoise(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1
  }
}

/** A short gentle hiss: band-passed noise, its sharpest spikes rounded off. */
const TICK: Recipe = {
  durationSec: 0.06,
  level: { accent: 0.701, plain: 0.363 },
  wave: (isAccent, sampleRate) => {
    const noise = seededNoise(1)
    // Band-pass biquad (Audio EQ Cookbook), constant 0 dB peak gain.
    const angle = (TAU * (isAccent ? 3600 : 2400)) / sampleRate
    const alpha = Math.sin(angle) / (2 * 1.2)
    const a0 = 1 + alpha
    let x1 = 0
    let x2 = 0
    let y1 = 0
    let y2 = 0
    return (t) => {
      const x = noise()
      const y =
        (alpha * (x - x2) + 2 * Math.cos(angle) * y1 - (1 - alpha) * y2) / a0
      x2 = x1
      x1 = x
      y2 = y1
      y1 = y
      return Math.tanh(3 * y) * Math.min(1, t / 0.0005) * Math.exp(-t / 0.011)
    }
  },
}

/** A clear pitched tone that holds, then dies away. */
const BEEP: Recipe = {
  durationSec: 0.09,
  level: { accent: 0.268, plain: 0.143 },
  wave: (isAccent) => {
    const frequency = isAccent ? 2093 : 1568
    const attack = 0.002
    const hold = 0.045
    return (t) => {
      const fall = Math.max(0, t - hold) / (BEEP.durationSec - hold)
      return (
        Math.sin(TAU * frequency * t) *
        Math.min(1, t / attack) *
        Math.exp(-t / 0.08) *
        (0.5 + 0.5 * Math.cos(Math.PI * fall))
      )
    }
  },
}

const RECIPES: Readonly<Record<SynthVoiceId, Recipe>> = {
  wood: WOOD,
  tick: TICK,
  beep: BEEP,
}

/** One beat of a voice as samples. The same every time it is asked for. */
export function clickSamples(
  id: SynthVoiceId,
  isAccent: boolean,
  sampleRate: number,
): Float32Array<ArrayBuffer> {
  const { durationSec, level, wave } = RECIPES[id]
  const next = wave(isAccent, sampleRate)
  const samples = new Float32Array(Math.round(durationSec * sampleRate))
  let peak = 0
  for (let i = 0; i < samples.length; i++) {
    const left = (samples.length - 1 - i) / sampleRate
    samples[i] = next(i / sampleRate) * Math.min(1, left / FADE_SEC)
    peak = Math.max(peak, Math.abs(samples[i]))
  }
  const gain = (isAccent ? level.accent : level.plain) / peak
  for (let i = 0; i < samples.length; i++) samples[i] *= gain
  return samples
}

const buffers = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>()

function bufferFor(
  ctx: BaseAudioContext,
  id: SynthVoiceId,
  isAccent: boolean,
): AudioBuffer {
  const made = buffers.get(ctx) ?? new Map<string, AudioBuffer>()
  buffers.set(ctx, made)
  const key = `${id} ${isAccent}`
  const cached = made.get(key)
  if (cached) return cached
  const samples = clickSamples(id, isAccent, ctx.sampleRate)
  const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
  buffer.copyToChannel(samples, 0)
  made.set(key, buffer)
  return buffer
}

function synthVoice(label: string, id: SynthVoiceId): ClickVoice {
  return {
    label,
    durationSec: RECIPES[id].durationSec,
    schedule: (ctx, time, isAccent) => {
      const source = ctx.createBufferSource()
      source.buffer = bufferFor(ctx, id, isAccent)
      source.connect(ctx.destination)
      source.start(time)
    },
  }
}

export const CLICK_VOICES: Readonly<Record<ClickVoiceId, ClickVoice>> = {
  today: {
    label: "Today's",
    durationSec: CLICK_DURATION_SEC,
    schedule: scheduleClick,
  },
  wood: synthVoice('Wood block', 'wood'),
  tick: synthVoice('Soft tick', 'tick'),
  beep: synthVoice('Bright beep', 'beep'),
}

/** In the order they are offered. */
export const CLICK_VOICE_IDS: readonly ClickVoiceId[] = [
  'today',
  'wood',
  'tick',
  'beep',
]
