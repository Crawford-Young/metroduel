import { button, readTarget, startMatch, tapTempo } from './play'
import { expect, test } from './test'

test('Exit asks first: Stay keeps the match, Leave drops it unrecorded', async ({
  page,
}) => {
  await page.clock.install()
  await page.goto('/')
  await startMatch(page, { mode: 'Tap the BPM', opponent: 'Solo vs AI' })
  // One finished round, so there is something to lose.
  await tapTempo(page, await readTarget(page))
  await button(page, 'Next round').click()
  await expect(page.getByText('Round 2 · VS')).toBeVisible()
  const target = await readTarget(page)

  const question = page.getByText('Leave match?')
  await button(page, 'Exit').click()
  await expect(question).toBeVisible()
  await expect(page.getByText("It won't be saved.")).toBeVisible()
  await button(page, 'Stay').click()
  await expect(question).toHaveCount(0)
  await expect(page.getByText('Round 2 · VS')).toBeVisible()
  expect(await readTarget(page)).toBe(target)

  await button(page, 'Exit').click()
  await button(page, 'Leave').click()
  await expect(page.getByTestId('menu-play')).toBeVisible()

  await page.getByTestId('menu-stats').click()
  await expect(page.getByText('No matches yet')).toBeVisible()
  await page.reload()
  // Back and in again: the page as exported says this too, before the app has read what it saved.
  await page.getByTestId('page-back').click()
  await page.getByTestId('menu-stats').click()
  await expect(page.getByText('No matches yet')).toBeVisible()
})
