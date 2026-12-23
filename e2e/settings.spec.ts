import { expect, test } from './test'

test('settings outlive a reload', async ({ page }) => {
  await page.goto('/settings')
  const sound = page.getByLabel('Sound', { exact: true })
  const haptics = page.getByLabel('Haptics', { exact: true })
  await expect(sound).toBeChecked()
  // One stop per setting for the keyboard and for a screen reader.
  await expect(page.getByRole('switch')).toHaveCount(2)
  await sound.click()
  await expect(sound).not.toBeChecked()
  await page.reload()
  await expect(sound).not.toBeChecked()
  await expect(haptics).toBeChecked()
})
