import { renderRouter, screen } from 'expo-router/testing-library'
import { Text } from 'react-native'

import RootLayout from '@/app/_layout'
import { appAds } from '@/lib/ads/app-ads'

// The Tailwind entry is for Metro/NativeWind, not Jest's JS parser.
jest.mock('@/global.css', () => ({}))

// renderRouter switches to fake timers.
afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('root layout', () => {
  it('starts the ads consent flow once at launch', async () => {
    const start = jest.spyOn(appAds, 'start')
    await renderRouter({
      _layout: RootLayout,
      index: () => <Text>home</Text>,
    })

    expect(screen.getByText('home')).toBeOnTheScreen()
    expect(start).toHaveBeenCalledTimes(1)
  })
})
