import {
  fireEvent,
  renderRouter,
  screen,
  within,
} from 'expo-router/testing-library'
import { Text } from 'react-native'

import HomeScreen from '@/app/index'
import { setUpNativeStyles, styleOf } from '@/test-support/native-styles'

// renderRouter switches to fake timers.
afterEach(() => jest.useRealTimers())

// expo-router 57 types renderRouter as sync, but under RNTL 14 it wraps an
// async render (and its toHavePathname matcher can't see the result), so
// await it and assert on the rendered route instead.
async function renderHome(): Promise<void> {
  await renderRouter({
    index: HomeScreen,
    // Stand-ins: the real routes need native modules and app singletons.
    match: () => <Text>match route</Text>,
    stats: () => <Text>stats route</Text>,
    settings: () => <Text>settings route</Text>,
  })
}

describe('home route', () => {
  it('shows the title and the three ways in', async () => {
    await renderHome()

    expect(screen.getByRole('header', { name: 'MetroDuel' })).toBeOnTheScreen()
    for (const name of ['Play', 'Stats', 'Settings']) {
      expect(screen.getByRole('link', { name })).toBeOnTheScreen()
    }
  })

  it('draws a four-tick emblem that VoiceOver skips', async () => {
    await renderHome()

    expect(screen.queryByTestId('home-emblem')).toBeNull()
    const emblem = screen.getByTestId('home-emblem', {
      includeHiddenElements: true,
    })
    expect(emblem.children).toHaveLength(4)
  })

  it('scrolls, so large text or a short phone clips nothing', async () => {
    await renderHome()

    expect(
      within(screen.getByTestId('home-scroll')).getByRole('link', {
        name: 'Settings',
      }),
    ).toBeOnTheScreen()
  })

  it('shrinks the name to one line instead of breaking it at large text', async () => {
    await renderHome()

    const title = screen.getByRole('header', { name: 'MetroDuel' })
    expect(title).toHaveProp('numberOfLines', 1)
    expect(title).toHaveProp('adjustsFontSizeToFit', true)
  })

  it.each([
    ['Play', 'match route'],
    ['Stats', 'stats route'],
    ['Settings', 'settings route'],
  ])('%s opens its route', async (name, route) => {
    await renderHome()
    expect(screen.queryByText(route)).toBeNull()

    await fireEvent.press(screen.getByRole('link', { name }))

    expect(screen.getByText(route)).toBeOnTheScreen()
  })
})

describe('home route at large text', () => {
  setUpNativeStyles('app/index.tsx')

  it('leaves room for "Settings" at the largest size on a small phone', async () => {
    await renderHome()

    // 14 pt a side: more, and the word is wider than its button at 320 pt.
    const settings = screen.getByRole('link', { name: 'Settings' })
    expect(styleOf(settings).paddingLeft).toBe(14)
    const menu = settings.parent
    if (!menu) throw new Error('the menu has no box')
    expect(styleOf(menu).minWidth).toBe(196)
    expect(styleOf(menu).maxWidth).toBe('100%')
  })

  it('wraps the tagline inside the screen', async () => {
    await renderHome()

    expect(styleOf(screen.getByText('Tempo battles')).maxWidth).toBe('100%')
  })
})
