import {
  launch,
  press,
  resetPhone,
  wordsOnScreen,
} from '@/test-support/wrong-input'

import { screen } from 'expo-router/testing-library'

import appConfig from '../../app.json'

beforeEach(resetPhone)
afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('a link to a page that does not exist', () => {
  it("shows the app's own page, whose one button opens the menu", async () => {
    await launch('/tournament/42')

    expect(
      screen.getByRole('header', { name: 'Page not found' }),
    ).toBeOnTheScreen()
    // Expo's page prints the raw link and a developer's site map.
    expect(wordsOnScreen()).not.toMatch(/tournament|sitemap|unmatched/i)

    await press('Back to menu')
    expect(screen.getByRole('header', { name: 'MetroDuel' })).toBeOnTheScreen()
  })

  it("leaves out Expo's site map, a page for developers", () => {
    expect(appConfig.expo.plugins).toContainEqual([
      'expo-router',
      { sitemap: false },
    ])
  })
})
