// The whole game as one file on disk (`pnpm build:play`), opened with the network cut off.
import {
  copyFile,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import type { Page } from '@playwright/test'

import {
  button,
  dialGuess,
  expectStats,
  hearTempo,
  leaveEndScreen,
  listenIn,
  playToTheEnd,
  readTarget,
  startMatch,
  tapTempo,
  type MatchChoice,
  type Surface,
} from './play'
import { expect, test as base } from './test'

const BUILD_DIR = 'dist-play'
const BUILT_FILE = join(BUILD_DIR, 'metroduel.html')
/** A second download of the same file is named like this. */
const DOWNLOAD_NAME = 'metroduel (1).html'
const MAX_BYTES = 1_500_000
const FIRST_GUESS = 120
const MISS = 20
/** The click's gain is 0.5 to 1.0; anything near silence is far below this. */
const AUDIBLE_PEAK = 0.1

interface Fixtures {
  /** Requests for anything that is not in the file. Always expected empty. */
  readonly sealed: void
  /** An empty folder holding only a copy of the built file. */
  readonly folder: string
  /** The file:// address of that copy. */
  readonly game: string
}

const test = base.extend<Fixtures>({
  sealed: [
    async ({ context }, runTest) => {
      const outside: string[] = []
      const local = /^(file|data|blob):/
      context.on('request', (request) => {
        if (!local.test(request.url())) outside.push(request.url())
      })
      await context.route(
        (url) => !local.test(url.href),
        (route) => route.abort(),
      )
      await context.setOffline(true)
      await runTest()
      expect(outside, 'requests outside the file').toEqual([])
    },
    { auto: true },
  ],
  // Playwright wants a pattern here even with nothing to take from it.
  // eslint-disable-next-line no-empty-pattern
  folder: async ({}, runTest) => {
    const folder = await mkdtemp(join(tmpdir(), 'metroduel-'))
    await copyFile(BUILT_FILE, join(folder, DOWNLOAD_NAME))
    await runTest(folder)
    await rm(folder, { recursive: true, force: true })
  },
  game: async ({ folder }, runTest) => {
    await runTest(pathToFileURL(join(folder, DOWNLOAD_NAME)).href)
  },
})

const menu = (surface: Surface) => surface.getByTestId('menu-play')

async function open(page: Page, game: string): Promise<void> {
  await page.goto(game)
  await expect(menu(page)).toBeVisible()
}

/** One hot-seat turn: look away, then Ready. */
async function ready(surface: Surface, player: 'P1' | 'P2'): Promise<void> {
  await expect(
    surface.getByRole('heading', { name: `${player}'s turn` }),
  ).toBeVisible()
  await button(surface, 'Ready').click()
}

async function guess(surface: Surface, bpm: number): Promise<void> {
  await dialGuess(surface, { from: FIRST_GUESS, to: bpm })
  await button(surface, 'Submit').click()
}

/** A tempo `MISS` away from `bpm` that the picker can reach. */
const wrong = (bpm: number): number =>
  bpm > FIRST_GUESS ? bpm - MISS : bpm + MISS

/** One round of each kind of match, won by the first player. */
const ROUNDS: readonly (MatchChoice & {
  readonly headline: string
  readonly playRound: (page: Page) => Promise<void>
})[] = [
  {
    mode: 'Tap the BPM',
    opponent: 'Solo vs AI',
    headline: 'You win',
    playRound: async (page) => tapTempo(page, await readTarget(page)),
  },
  {
    mode: 'Guess the BPM',
    opponent: 'Solo vs AI',
    headline: 'You win',
    playRound: async (page) => guess(page, await hearTempo(page)),
  },
  {
    mode: 'Tap the BPM',
    opponent: 'Hot-seat',
    headline: 'P1 wins',
    playRound: async (page) => {
      await ready(page, 'P1')
      const target = await readTarget(page)
      await tapTempo(page, target)
      await ready(page, 'P2')
      await tapTempo(page, target - MISS)
    },
  },
  {
    mode: 'Guess the BPM',
    opponent: 'Hot-seat',
    headline: 'P1 wins',
    playRound: async (page) => {
      await ready(page, 'P1')
      const heard = await hearTempo(page)
      await guess(page, heard)
      await ready(page, 'P2')
      await guess(page, wrong(heard))
    },
  },
]

test('setup offers exactly the modes the matches below play', async ({
  page,
  game,
}) => {
  await open(page, game)
  await menu(page).click()
  await expect(page.getByRole('radio', { name: /BPM$/ })).toHaveCount(2)
  await expect(
    page.getByRole('radio', { name: /^(Solo vs AI|Hot-seat)/ }),
  ).toHaveCount(2)
})

for (const { mode, opponent, headline, playRound } of ROUNDS) {
  test(`a whole match: ${mode}, ${opponent}`, async ({ page, game }) => {
    await listenIn(page)
    await page.clock.install()
    await open(page, game)
    await startMatch(page, { mode, opponent })
    const rounds = await playToTheEnd(page, () => playRound(page))
    await leaveEndScreen(page, { headline, rounds })
    await page.getByTestId('menu-stats').click()
    await expectStats(page, ['Matches played: 1'])
  })
}

interface Heard {
  /** The loudest sample sent to the speakers since the page opened. */
  peak: () => number
  /** The audio context's state each time a sound was scheduled. */
  states: string[]
}

declare global {
  interface Window {
    heard: Heard
  }
}

test('clicks sound: a running audio context carries a signal', async ({
  page,
  game,
}) => {
  // Copies whatever is connected to the speakers into an analyser as well.
  await page.addInitScript(() => {
    const taps = new Map<BaseAudioContext, AnalyserNode>()
    let loudest = 0
    window.heard = {
      states: [],
      peak: () => {
        for (const analyser of taps.values()) {
          const samples = new Float32Array(analyser.fftSize)
          analyser.getFloatTimeDomainData(samples)
          for (const sample of samples) {
            loudest = Math.max(loudest, Math.abs(sample))
          }
        }
        return loudest
      },
    }
    const connect = AudioNode.prototype.connect as (
      this: AudioNode,
      to: AudioNode,
    ) => AudioNode
    AudioNode.prototype.connect = function (
      this: AudioNode,
      to: AudioNode,
    ): AudioNode {
      if (to === this.context.destination) {
        let analyser = taps.get(this.context)
        if (!analyser) {
          analyser = this.context.createAnalyser()
          analyser.fftSize = 32768
          taps.set(this.context, analyser)
        }
        connect.call(this, analyser)
      }
      return connect.call(this, to)
    } as typeof AudioNode.prototype.connect
    const { start } = OscillatorNode.prototype
    OscillatorNode.prototype.start = function (when = 0): void {
      window.heard.states.push(this.context.state)
      start.call(this, when)
    }
  })
  await open(page, game)
  await startMatch(page, { mode: 'Guess the BPM', opponent: 'Solo vs AI' })
  expect(await page.evaluate(() => window.heard.peak())).toBe(0)
  await button(page, 'Listen').click()
  await page.waitForFunction((loud) => window.heard.peak() > loud, AUDIBLE_PEAK)
  const states = await page.evaluate(() => window.heard.states)
  expect(states).toEqual(Array(8).fill('running'))
})

test('every sub-page opens and leads back, by its button and by the browser', async ({
  page,
  game,
}) => {
  await open(page, game)
  const pages = [
    { link: 'menu-play', back: () => button(page, 'Back').click() },
    { link: 'menu-stats', back: () => page.getByTestId('page-back').click() },
    {
      link: 'menu-settings',
      back: () => page.getByTestId('page-back').click(),
    },
  ]
  for (const { link, back } of pages) {
    await page.getByTestId(link).click()
    await expect(menu(page)).toBeHidden()
    await back()
    await expect(menu(page)).toBeVisible()

    await page.getByTestId(link).click()
    await expect(menu(page)).toBeHidden()
    await page.goBack()
    await expect(menu(page)).toBeVisible()
    await page.goForward()
    await expect(menu(page)).toBeHidden()
    await page.goBack()
    await expect(menu(page)).toBeVisible()
  }
  // Back out of a match under way, and the next one starts as usual.
  await startMatch(page, { mode: 'Tap the BPM', opponent: 'Solo vs AI' })
  await page.goBack()
  await expect(menu(page)).toBeVisible()
  await startMatch(page, { mode: 'Tap the BPM', opponent: 'Solo vs AI' })
  expect(page.url()).toBe(game)
})

test('a reload lands on the menu and keeps the settings', async ({
  page,
  game,
}) => {
  await open(page, game)
  await page.getByTestId('menu-settings').click()
  const sound = page.getByLabel('Sound', { exact: true })
  await sound.click()
  await expect(sound).not.toBeChecked()
  await page.reload()
  await expect(menu(page)).toBeVisible()
  await page.getByTestId('menu-settings').click()
  await expect(sound).not.toBeChecked()
  await expect(page.getByLabel('Haptics', { exact: true })).toBeChecked()
})

test('plays on where the browser refuses to change its history', async ({
  page,
  game,
}) => {
  await page.addInitScript(() => {
    const refuse = (): never => {
      throw new DOMException('refused', 'SecurityError')
    }
    History.prototype.pushState = refuse
    History.prototype.replaceState = refuse
  })
  await open(page, game)
  await page.getByTestId('menu-stats').click()
  await expect(page.getByText('No matches yet')).toBeVisible()
  await page.getByTestId('page-back').click()
  await startMatch(page, { mode: 'Tap the BPM', opponent: 'Hot-seat' })
  await button(page, 'Exit').click()
  await button(page, 'Leave').click()
  await expect(menu(page)).toBeVisible()
})

test('plays a match in a sandboxed frame with no storage and no address', async ({
  page,
  folder,
}) => {
  const html = await readFile(join(folder, DOWNLOAD_NAME), 'utf8')
  const escaped = html.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  const host = join(folder, 'viewer.html')
  await writeFile(
    host,
    `<!doctype html><style>body{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe sandbox="allow-scripts" srcdoc="${escaped}"></iframe>`,
  )
  await listenIn(page)
  await page.goto(pathToFileURL(host).href)
  const frame = page.frames()[1]
  await expect(menu(frame)).toBeVisible()
  expect(
    await frame.evaluate(() => {
      try {
        return String(window.localStorage)
      } catch (error) {
        return (error as Error).name
      }
    }),
  ).toBe('SecurityError')

  await startMatch(frame, { mode: 'Guess the BPM', opponent: 'Solo vs AI' })
  const rounds = await playToTheEnd(frame, async () => {
    await guess(frame, await hearTempo(frame))
  })
  await button(frame, 'Exit').click()
  await expect(menu(frame)).toBeVisible()
  expect(rounds).toBeGreaterThan(0)
  await frame.getByTestId('menu-stats').click()
  await expect(
    frame.getByLabel('Matches played: 1', { exact: true }),
  ).toBeVisible()
  await frame.getByTestId('page-back').click()
  await expect(menu(frame)).toBeVisible()
})

for (const scheme of ['light', 'dark'] as const) {
  test(`follows the system's ${scheme} scheme`, async ({ page, game }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await open(page, game)
    const title = page.getByRole('heading', { name: 'MetroDuel' })
    await expect(title).toHaveCSS(
      'color',
      scheme === 'light' ? 'rgb(10, 10, 11)' : 'rgb(250, 250, 250)',
    )
  })
}

test('says so in words on a browser too old to unpack it', async ({
  page,
  game,
}) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, 'DecompressionStream')
  })
  await page.goto(game)
  await expect(page.getByText(/This browser is too old/)).toBeVisible()
})

test('is one small file that points at nothing outside itself', async () => {
  expect(await readdir(BUILD_DIR)).toEqual(['metroduel.html'])
  expect((await stat(BUILT_FILE)).size).toBeLessThan(MAX_BYTES)
  const html = await readFile(BUILT_FILE, 'utf8')
  const loads = [...html.matchAll(/\s(?:src|href)\s*=\s*["']([^"']*)/gi)]
  expect(
    loads.map(([, url]) => url).filter((url) => !url.startsWith('data:')),
  ).toEqual([])
  expect(html).not.toMatch(/url\(\s*["']?(?!data:)|@import/i)
})
