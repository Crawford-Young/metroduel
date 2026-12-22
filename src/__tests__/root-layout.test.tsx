import { act, renderRouter, screen } from 'expo-router/testing-library'
import { router, useTheme } from 'expo-router'
import { Text } from 'react-native'

import RootLayout from '@/app/_layout'
import { appAds } from '@/lib/ads/app-ads'
import { reportScheme } from '@/test-support/appearance'

// The Tailwind entry is for Metro/NativeWind, not Jest's JS parser.
jest.mock('@/global.css', () => ({}))
jest.mock('react-native/Libraries/Utilities/Appearance', () =>
  jest.requireActual('@/test-support/appearance'),
)

// renderRouter switches to fake timers.
afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

function Home(): React.JSX.Element {
  return <Text>{useTheme().dark ? 'dark theme' : 'light theme'}</Text>
}

async function renderLayout(): Promise<void> {
  await renderRouter({ _layout: RootLayout, index: Home })
}

describe('root layout', () => {
  it('starts the ads consent flow once at launch', async () => {
    const start = jest.spyOn(appAds, 'start')
    await renderLayout()

    expect(screen.getByText(/theme/)).toBeOnTheScreen()
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('themes navigation dark without an OS preference, then follows it', async () => {
    await renderLayout()
    expect(screen.getByText('dark theme')).toBeOnTheScreen()

    await act(async () => reportScheme('light'))
    expect(screen.getByText('light theme')).toBeOnTheScreen()

    await act(async () => reportScheme('dark'))
    expect(screen.getByText('dark theme')).toBeOnTheScreen()
  })

  // start() is a no-op once consent is settled, so this is the offline retry.
  it('calls start() again on each return to the menu, and nowhere else', async () => {
    const start = jest.spyOn(appAds, 'start')
    await renderRouter({
      _layout: RootLayout,
      index: () => <Text>home</Text>,
      settings: () => <Text>settings</Text>,
    })

    await act(async () => router.push('/settings'))
    expect(screen.getByText('settings')).toBeOnTheScreen()
    expect(start).toHaveBeenCalledTimes(1)

    await act(async () => router.dismissTo('/'))
    expect(screen.getByText('home')).toBeOnTheScreen()
    expect(start).toHaveBeenCalledTimes(2)
  })

  it('starts the flow when a deep link skips the menu', async () => {
    const start = jest.spyOn(appAds, 'start')
    await renderRouter(
      {
        _layout: RootLayout,
        index: () => <Text>home</Text>,
        settings: () => <Text>settings</Text>,
      },
      { initialUrl: '/settings' },
    )

    expect(screen.getByText('settings')).toBeOnTheScreen()
    expect(start).toHaveBeenCalledTimes(1)
  })
})
