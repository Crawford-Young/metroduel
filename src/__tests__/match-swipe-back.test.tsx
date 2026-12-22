import { Stack } from 'expo-router'
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library'
import { Text } from 'react-native'

import MatchRoute from '@/app/match'

// The native click, which Jest can't load.
jest.mock('@/hooks/useTempoPlayback', () => ({
  useTempoPlayback: () => ({ play: jest.fn() }),
}))

// renderRouter switches to fake timers.
afterEach(() => jest.useRealTimers())

/** What the native screen around this text was told about the back swipe. */
function swipeBack(text: string): unknown {
  let node = screen.getByText(text).parent
  while (node && !('gestureEnabled' in node.props)) node = node.parent
  return node?.props.gestureEnabled
}

it('lets a back swipe leave the setup, but not a match in play', async () => {
  await renderRouter(
    {
      _layout: () => <Stack />,
      index: () => <Text>home</Text>,
      match: MatchRoute,
    },
    { initialUrl: '/match' },
  )
  expect(swipeBack('Start match')).toBe(true)

  await fireEvent.press(screen.getByRole('button', { name: 'Start match' }))

  expect(swipeBack('Tap this tempo')).toBe(false)
})
