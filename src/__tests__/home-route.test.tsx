import { fireEvent, renderRouter, screen } from 'expo-router/testing-library'
import { Text } from 'react-native'

import HomeScreen from '@/app/index'

// renderRouter switches to fake timers.
afterEach(() => jest.useRealTimers())

describe('home route', () => {
  it('Play opens the match route', async () => {
    // expo-router 57 types this as sync, but under RNTL 14 it wraps an async
    // render (and its toHavePathname matcher can't see the result), so await
    // it and assert on the rendered route instead.
    await renderRouter({
      index: HomeScreen,
      // Stand-in: the real match route needs the native audio module.
      match: () => <Text>match route</Text>,
    })
    expect(screen.queryByText('match route')).toBeNull()

    await fireEvent.press(screen.getByRole('link', { name: 'Play' }))

    expect(screen.getByText('match route')).toBeOnTheScreen()
  })
})
