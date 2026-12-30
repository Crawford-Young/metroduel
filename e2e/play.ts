// Plays the game through its own screens, as a player would.
import type { Frame, Locator, Page } from '@playwright/test'

import { expect } from './test'

const TAPS = 4
const CLICKS = 8
const MS_PER_MINUTE = 60_000
/** A target of the round being tapped, spoken as "120 BPM". */
const TARGET_LABEL = /^\d+ BPM$/

/** Where the game is drawn: the page itself, or a frame inside one. */
export type Surface = Page | Frame

declare global {
  interface Window {
    /** When each click was scheduled, in seconds on the audio clock. */
    clicks: number[]
  }
}

export const button = (page: Surface, name: string): Locator =>
  page.getByRole('button', { name, exact: true })

export const option = (page: Surface, name: string): Locator =>
  page.getByRole('radio', { name })

export interface MatchChoice {
  readonly mode: 'Tap the BPM' | 'Guess the BPM'
  readonly opponent: 'Solo vs AI' | 'Hot-seat'
}

/** From the menu, through match setup, into round 1. */
export async function startMatch(
  page: Surface,
  { mode, opponent }: MatchChoice,
): Promise<void> {
  await page.getByTestId('menu-play').click()
  await option(page, mode).click()
  await option(page, opponent).click()
  await button(page, 'Start match').click()
  await expect(page.getByText('Round 1 · VS')).toBeVisible()
}

/** The tempo the tap screen asks for. */
export async function readTarget(page: Page): Promise<number> {
  const label = await page.getByLabel(TARGET_LABEL).getAttribute('aria-label')
  return Number.parseInt(label ?? '', 10)
}

/**
 * Taps the pad at exactly `bpm`. Needs `page.clock.install()` before the first
 * goto: the page's clock stands still but for one beat between taps, so a slow
 * machine can't change the tempo. Time runs on its own again afterwards.
 */
export async function tapTempo(page: Page, bpm: number): Promise<void> {
  const pad = button(page, 'Tap')
  await expect(pad).toBeEnabled()
  // The clock only pauses at a time still ahead of it. Nothing on this screen
  // waits for a timer, so jumping a minute skips nothing.
  const now = await page.evaluate(() => Date.now())
  await page.clock.pauseAt(now + MS_PER_MINUTE)
  await pad.click()
  for (let tap = 1; tap < TAPS; tap++) {
    await page.clock.runFor(Math.round(MS_PER_MINUTE / bpm))
    await pad.click()
  }
  await page.clock.resume()
}

/** Notes the start of every sound the page schedules. */
export async function listenIn(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.clicks = []
    const { start } = OscillatorNode.prototype
    OscillatorNode.prototype.start = function (when = 0): void {
      window.clicks.push(when)
      start.call(this, when)
    }
  })
}

/** Presses Listen and works out the tempo of the clicks it plays. */
export async function hearTempo(page: Surface): Promise<number> {
  await page.evaluate(() => {
    window.clicks = []
  })
  await button(page, 'Listen').click()
  await expect(button(page, 'Listen (1 left)')).toBeVisible()
  await page.waitForFunction((n) => window.clicks.length === n, CLICKS)
  const clicks = await page.evaluate(() => window.clicks)
  return Math.round((60 * (CLICKS - 1)) / (clicks[CLICKS - 1] - clicks[0]))
}

/** Dials the guess picker from `from` to `to`, by its own buttons. */
export async function dialGuess(
  page: Surface,
  { from, to }: { readonly from: number; readonly to: number },
): Promise<void> {
  const direction = to > from ? 'Raise' : 'Lower'
  const distance = Math.abs(to - from)
  const presses = { 10: Math.floor(distance / 10), 1: distance % 10 }
  for (const step of [10, 1] as const) {
    for (let i = 0; i < presses[step]; i++) {
      await button(page, `${direction} by ${step}`).click()
    }
  }
}

/** Plays rounds until the end screen; returns how many it took. */
export async function playToTheEnd(
  page: Surface,
  playRound: () => Promise<void>,
): Promise<number> {
  const over = page.getByText('Match over')
  const next = button(page, 'Next round')
  for (let round = 1; ; round++) {
    await playRound()
    await expect(over.or(next)).toBeVisible()
    if (await over.isVisible()) return round
    await next.click()
  }
}

/** The end screen after `rounds`, then Exit to the menu. */
export async function leaveEndScreen(
  page: Page,
  { headline, rounds }: { readonly headline: string; readonly rounds: number },
): Promise<void> {
  await expect(page.getByRole('heading', { name: headline })).toBeVisible()
  await expect(
    page.getByText(`${rounds} ${rounds === 1 ? 'round' : 'rounds'} played`),
  ).toBeVisible()
  await expect(button(page, 'Rematch')).toBeEnabled()
  await button(page, 'Exit').click()
  await expect(page.getByTestId('menu-play')).toBeVisible()
}

/** One element per fact on the stats screen, by what it says aloud. */
export async function expectStats(
  page: Page,
  facts: readonly string[],
): Promise<void> {
  for (const fact of facts) {
    await expect(page.getByLabel(fact, { exact: true })).toBeVisible()
  }
}
