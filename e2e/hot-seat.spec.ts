import type { Page } from '@playwright/test'

import {
  button,
  dialGuess,
  expectStats,
  leaveEndScreen,
  playToTheEnd,
  readTarget,
  startMatch,
  tapTempo,
} from './play'
import { expect, test } from './test'

const FIRST_GUESS = 120
// P1 misses by 1 and P2 by 20. The gap of 19 costs P2 19, 38, 57, then the rest.
const P2_MISS = 20
const ROUNDS = 4

/**
 * The look-away screen is up for `player`, and nothing on the page gives away
 * the round: every target and answer is drawn and spoken with "BPM", and the
 * stage under the health bars holds these two lines and no more.
 */
async function lookAway(page: Page, player: 'P1' | 'P2'): Promise<void> {
  await expect(
    page.getByRole('heading', { name: `${player}'s turn` }),
  ).toBeVisible()
  await expect(page.getByTestId('match-stage-body')).toHaveText(
    `${player}'s turnOther player, look away. Press Ready when ${player} is set.`,
  )
  await expect(page.getByText(/BPM/)).toHaveCount(0)
  await expect(page.getByLabel(/BPM/)).toHaveCount(0)
  await button(page, 'Ready').click()
}

test('Tap: a hot-seat match hides every turn and stays off the AI ladder', async ({
  page,
}) => {
  await page.clock.install()
  await page.goto('/')
  await startMatch(page, { mode: 'Tap the BPM', opponent: 'Hot-seat' })
  const rounds = await playToTheEnd(page, async () => {
    await lookAway(page, 'P1')
    const target = await readTarget(page)
    // Off by one, so P1's answer is a number of its own.
    await tapTempo(page, target + 1)

    await lookAway(page, 'P2')
    expect(await readTarget(page)).toBe(target)
    await tapTempo(page, target - P2_MISS)

    await expect(
      page.getByLabel(`P1, ${target + 1} BPM, 1 too fast, closest`),
    ).toBeVisible()
    await expect(
      page.getByLabel(`P2, ${target - P2_MISS} BPM, ${P2_MISS} too slow`),
    ).toBeVisible()
  })
  expect(rounds).toBe(ROUNDS)
  await leaveEndScreen(page, { headline: 'P1 wins', rounds })

  await page.getByTestId('menu-stats').click()
  await expectStats(page, [
    'Matches played: 1',
    'Hot-seat matches: 1',
    'Solo streak: 0',
    'Rookie: 0 wins, 0 losses',
    'Regular, locked. Beat Rookie to unlock',
  ])
  await expect(page.getByTestId('recent-match')).toHaveText(/P1 won/)
})

test("Guess: P2 never sees P1's guess", async ({ page }) => {
  await page.goto('/')
  await startMatch(page, { mode: 'Guess the BPM', opponent: 'Hot-seat' })
  const picked = (bpm: number) =>
    page.getByLabel('Your guess').getByText(String(bpm), { exact: true })

  await lookAway(page, 'P1')
  await dialGuess(page, { from: FIRST_GUESS, to: 143 })
  await expect(picked(143)).toBeVisible()
  await expect(
    page.getByRole('slider', { name: 'Your guess' }),
  ).toHaveAttribute('aria-valuetext', '143 BPM')
  await button(page, 'Submit').click()

  await lookAway(page, 'P2')
  await expect(picked(FIRST_GUESS)).toBeVisible()
  await expect(page.getByText('143')).toHaveCount(0)
})
