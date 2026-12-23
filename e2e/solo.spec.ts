import type { Page } from '@playwright/test'

import {
  button,
  dialGuess,
  expectStats,
  leaveEndScreen,
  option,
  playToTheEnd,
  readTarget,
  startMatch,
  tapTempo,
} from './play'
import { expect, test } from './test'

const FIRST_GUESS = 120
const CLICKS = 8

test('Tap: beating Rookie unlocks Regular, and both outlive a reload', async ({
  page,
}) => {
  await page.clock.install()
  await page.goto('/match')
  await expect(option(page, 'Rookie')).toBeEnabled()
  await expect(option(page, 'Regular, locked')).toBeDisabled()
  await button(page, 'Back').click()

  // Tapping every target exactly loses no round, so the win isn't luck.
  await startMatch(page, { mode: 'Tap the BPM', opponent: 'Solo vs AI' })
  const rounds = await playToTheEnd(page, async () => {
    const target = await readTarget(page)
    await tapTempo(page, target)
    await expect(
      page.getByText(new RegExp(`Target ${target} BPM$`)),
    ).toBeVisible()
    await expect(
      page.getByLabel(new RegExp(`^You, ${target} BPM, exact`)),
    ).toBeVisible()
  })
  await leaveEndScreen(page, { headline: 'You win', rounds })

  const expectWin = async (): Promise<void> => {
    await expectStats(page, [
      'Matches played: 1',
      'Solo streak: 1',
      'Rookie: 1 win, 0 losses',
      'Regular: 0 wins, 0 losses',
      'Pro, locked. Beat Regular to unlock',
    ])
    await expect(page.getByTestId('recent-match')).toHaveText(
      /Win vs Rookie AI/,
    )
  }
  await page.getByTestId('menu-stats').click()
  await expectWin()
  await page.reload()
  await expectWin()

  await page.getByTestId('page-back').click()
  await page.getByTestId('menu-play').click()
  // Setup picks the toughest open tier.
  await expect(option(page, 'Regular')).toBeEnabled()
  await expect(option(page, 'Regular')).toBeChecked()
  await expect(option(page, 'Rookie')).not.toBeChecked()
  await expect(option(page, 'Pro, locked')).toBeDisabled()
  await button(page, 'Start match').click()
  await expect(
    page.getByRole('progressbar', { name: /^Regular AI health/ }),
  ).toHaveAttribute('aria-valuetext', '160 of 160 HP')
})

declare global {
  interface Window {
    /** When each click was scheduled, in seconds on the audio clock. */
    clicks: number[]
  }
}

/** Notes the start of every sound the page schedules. */
async function listenIn(page: Page): Promise<void> {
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
async function hearTempo(page: Page): Promise<number> {
  await page.evaluate(() => {
    window.clicks = []
  })
  await button(page, 'Listen').click()
  await expect(button(page, 'Listen (1 left)')).toBeVisible()
  await page.waitForFunction((n) => window.clicks.length === n, CLICKS)
  const clicks = await page.evaluate(() => window.clicks)
  return Math.round((60 * (CLICKS - 1)) / (clicks[CLICKS - 1] - clicks[0]))
}

test('Guess: a match won by ear reaches the end screen and the stats', async ({
  page,
}) => {
  await listenIn(page)
  await page.goto('/')
  await startMatch(page, { mode: 'Guess the BPM', opponent: 'Solo vs AI' })
  const rounds = await playToTheEnd(page, async () => {
    const heard = await hearTempo(page)
    await dialGuess(page, { from: FIRST_GUESS, to: heard })
    await button(page, 'Submit').click()
    await expect(
      page.getByText(new RegExp(`Target ${heard} BPM$`)),
    ).toBeVisible()
    await expect(
      page.getByLabel(new RegExp(`^You, ${heard} BPM, exact`)),
    ).toBeVisible()
  })
  await leaveEndScreen(page, { headline: 'You win', rounds })
  await page.getByTestId('menu-stats').click()
  await expectStats(page, ['Matches played: 1', 'Rookie: 1 win, 0 losses'])
})
