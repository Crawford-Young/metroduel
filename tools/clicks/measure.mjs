// Renders every click voice in Chromium (OfflineAudioContext) with the app's own scheduling code,
// prints what it measures as Markdown, and exits 1 when a limit is broken. No network is used.
//
//   node tools/clicks/measure.mjs      (Node 22.18 or later; `pnpm exec playwright install chromium`)
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'

import { chromium } from '@playwright/test'

const SRC = new URL('../../src/', import.meta.url)
/** The K-weighting coefficients below are the ones BS.1770 gives for this rate. */
const RATE = 48_000
const TEMPOS = [40, 200]
/** When the first beat is scheduled; the second is one beat later. */
const START_SEC = 0.1
const BASE = 'today'

const LIMITS = {
  loudnessLu: 0.5,
  peak: 1,
  onsetMs: 2,
  onsetSpreadMs: 2,
  decayDb: 40,
  /** Energy of one click at 200 bpm against the same click at 40. */
  tempoDb: 0.1,
  lowHz: 500,
  lowShare: 0.5,
}

// --- Rendering, in the browser ----------------------------------------------

const ORIGIN = 'http://clicks.invalid'

/** An app module as the browser can load it: types off, imports pointed here. */
async function moduleSource(path) {
  const source = await readFile(new URL(path, SRC), 'utf8')
  return stripTypeScriptTypes(source).replaceAll(
    "'@/lib/audio/click'",
    "'./click.js'",
  )
}

async function render() {
  const files = {
    '/click.js': await moduleSource('lib/audio/click.ts'),
    '/voices.js': await moduleSource('lib/audio/voices.ts'),
    '/': '<!doctype html><title>clicks</title>',
  }
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname
      return files[path] === undefined
        ? route.abort()
        : route.fulfill({
            body: files[path],
            contentType: path === '/' ? 'text/html' : 'text/javascript',
          })
    })
    await page.goto(`${ORIGIN}/`)
    return await page.evaluate(
      async ({ rate, tempos, start }) => {
        // Served above, in the page: not a file the linter can find.
        // eslint-disable-next-line import/no-unresolved
        const { CLICK_VOICE_IDS, CLICK_VOICES } = await import('/voices.js')
        const voices = []
        for (const id of CLICK_VOICE_IDS) {
          const voice = CLICK_VOICES[id]
          const renders = {}
          for (const bpm of tempos) {
            const interval = 60 / bpm
            const length = Math.ceil((start + 2 * interval) * rate)
            const ctx = new OfflineAudioContext(1, length, rate)
            for (let i = 0; i < 2; i++) {
              voice.schedule(ctx, start + i * interval, i === 0)
            }
            const buffer = await ctx.startRendering()
            renders[bpm] = Array.from(buffer.getChannelData(0))
          }
          voices.push({ id, label: voice.label, renders })
        }
        return voices
      },
      { rate: RATE, tempos: TEMPOS, start: START_SEC },
    )
  } finally {
    await browser.close()
  }
}

// --- Measuring ---------------------------------------------------------------

function biquad(input, [b0, b1, b2], [a1, a2]) {
  const out = new Float64Array(input.length)
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  for (let i = 0; i < input.length; i++) {
    const x = input[i]
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
    out[i] = y
    x2 = x1
    x1 = x
    y2 = y1
    y1 = y
  }
  return out
}

/** ITU-R BS.1770 K-weighting at 48 kHz: the shelf, then the high-pass. */
const kWeighted = (samples) =>
  biquad(
    biquad(
      samples,
      [1.53512485958697, -2.69169618940638, 1.19839281085285],
      [-1.69065929318241, 0.73248077421585],
    ),
    [1, -2, 1],
    [-1.99004745483398, 0.99007225036621],
  )

const energy = (samples) => samples.reduce((sum, s) => sum + s * s, 0)
const db = (ratio) => 10 * Math.log10(ratio)

/** Loudness of one click in a 400 ms window, the momentary block of BS.1770. */
const loudness = (click) => -0.691 + db(energy(kWeighted(click)) / (0.4 * RATE))

/** Power in each frequency bin of the click, zero-padded to a power of two. */
function spectrum(click) {
  const size = 2 ** 16
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  re.set(click.subarray(0, size))
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) [re[i], re[j]] = [re[j], re[i]]
  }
  for (let span = 2; span <= size; span *= 2) {
    const angle = (-2 * Math.PI) / span
    for (let from = 0; from < size; from += span) {
      for (let k = 0; k < span / 2; k++) {
        const cos = Math.cos(angle * k)
        const sin = Math.sin(angle * k)
        const a = from + k
        const b = a + span / 2
        const tre = re[b] * cos - im[b] * sin
        const tim = re[b] * sin + im[b] * cos
        re[b] = re[a] - tre
        im[b] = im[a] - tim
        re[a] += tre
        im[a] += tim
      }
    }
  }
  return Array.from({ length: size / 2 }, (_, i) => ({
    hz: (i * RATE) / size,
    power: re[i] ** 2 + im[i] ** 2,
  }))
}

/** IEC 61672 A-weighting, as a power gain (1 at 1 kHz). */
function aGain(hz) {
  const f2 = hz * hz
  const response =
    (12194 ** 2 * f2 * f2) /
    ((f2 + 20.6 ** 2) *
      Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) *
      (f2 + 12194 ** 2))
  return response ** 2 * 10 ** (2.0 / 10)
}

function spectral(click) {
  let total = 0
  let low = 0
  let weighted = 0
  for (const { hz, power } of spectrum(click)) {
    total += power
    if (hz < LIMITS.lowHz) low += power
    weighted += power * aGain(hz)
  }
  return { lowShare: low / total, aDb: db(weighted) }
}

/** One beat: from where it is scheduled up to where the next one is. */
function measureBeat(samples, bpm, beat) {
  const interval = 60 / bpm
  const from = Math.round((START_SEC + beat * interval) * RATE)
  const click = Float64Array.from(
    samples.slice(from, from + Math.round(interval * RATE)),
  )
  let peak = 0
  let peakAt = 0
  click.forEach((s, i) => {
    if (Math.abs(s) > peak) {
      peak = Math.abs(s)
      peakAt = i
    }
  })
  const onsetAt = click.findIndex((s) => Math.abs(s) >= peak / 10)
  const floor = peak * 10 ** (-LIMITS.decayDb / 20)
  const quietAt = click.findLastIndex((s) => Math.abs(s) > floor) + 1
  // Anything sounding before the first beat would be counted nowhere else.
  const early = beat === 0 && samples.slice(0, from).some((s) => s !== 0)
  return {
    peak,
    early,
    onsetMs: (onsetAt / RATE) * 1000,
    peakMs: (peakAt / RATE) * 1000,
    decayMs: (quietAt / RATE) * 1000,
    intervalMs: interval * 1000,
    energy: energy(click),
    loudness: loudness(click),
    ...spectral(click),
  }
}

// --- Report ------------------------------------------------------------------

const voices = await render()
const measured = voices.map(({ id, label, renders }) => ({
  id,
  label,
  beats: ['accent', 'plain'].map((name, beat) => {
    const [slow, fast] = TEMPOS.map((bpm) =>
      measureBeat(renders[bpm], bpm, beat),
    )
    return { name, slow, fast }
  }),
}))
const base = measured.find((voice) => voice.id === BASE)

const broken = []
const onsets = []
const rows = []
for (const { label, beats } of measured) {
  beats.forEach(({ name, slow, fast }, beat) => {
    const lu = slow.loudness - base.beats[beat].slow.loudness
    const a = slow.aDb - base.beats[beat].slow.aDb
    const peak = Math.max(slow.peak, fast.peak)
    const onset = Math.max(slow.onsetMs, fast.onsetMs)
    const tempo = db(fast.energy / slow.energy)
    onsets.push(slow.onsetMs, fast.onsetMs)
    const check = (ok, what) => {
      if (!ok) broken.push(`${label}, ${name}: ${what}`)
    }
    check(
      [lu, fast.loudness - base.beats[beat].fast.loudness].every(
        (d) => Math.abs(d) <= LIMITS.loudnessLu,
      ),
      `loudness is ${lu.toFixed(2)} LU from today's`,
    )
    check(peak <= LIMITS.peak, `peak is ${peak.toFixed(3)}`)
    check(onset <= LIMITS.onsetMs, `starts ${onset.toFixed(2)} ms late`)
    check(!slow.early && !fast.early, 'sounds before its beat')
    check(fast.decayMs < fast.intervalMs, 'still sounding at the next beat')
    check(Math.abs(tempo) <= LIMITS.tempoDb, 'energy changes with the tempo')
    check(slow.lowShare <= LIMITS.lowShare, 'is mostly below 500 Hz')
    rows.push([
      label,
      name,
      slow.loudness.toFixed(2),
      lu.toFixed(2),
      a.toFixed(2),
      peak.toFixed(3),
      onset.toFixed(3),
      slow.peakMs.toFixed(3),
      fast.decayMs.toFixed(1),
      tempo.toFixed(3),
      `${(slow.lowShare * 100).toFixed(1)}%`,
    ])
  })
}
const spread = Math.max(...onsets) - Math.min(...onsets)
if (spread > LIMITS.onsetSpreadMs) {
  broken.push(`the voices start up to ${spread.toFixed(2)} ms apart`)
}

const header = [
  'Voice',
  'Beat',
  'K loudness (LUFS, 400 ms)',
  "K vs today's (LU)",
  "A-weighted vs today's (dB)",
  'Sample peak',
  '10% point (ms)',
  'Peak at (ms)',
  '40 dB down by (ms)',
  'Energy 200 vs 40 bpm (dB)',
  'Energy below 500 Hz',
]
for (const row of [header, header.map(() => '---'), ...rows]) {
  console.log(`| ${row.join(' | ')} |`)
}
console.log(`\n10% points of all voices are within ${spread.toFixed(3)} ms.`)

if (broken.length > 0) {
  console.error(`\nLimits broken:\n${broken.map((b) => `- ${b}`).join('\n')}`)
  process.exit(1)
}
console.log('All limits met.')
