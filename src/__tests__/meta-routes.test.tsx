import { fireEvent, renderRouter, screen } from 'expo-router/testing-library'
import { Text } from 'react-native'

import SettingsRoute from '@/app/settings'
import StatsRoute from '@/app/stats'
import { DEFAULT_SETTINGS, useMetaStore } from '@/hooks/useMetaStore'
import { emptyStats } from '@/lib/meta/stats'

// renderRouter switches to fake timers.
afterEach(() => {
  jest.useRealTimers()
  useMetaStore.setState({ stats: emptyStats(), settings: DEFAULT_SETTINGS })
})

async function renderAt(path: '/stats' | '/settings'): Promise<void> {
  await renderRouter(
    {
      index: () => <Text>home</Text>,
      stats: StatsRoute,
      settings: SettingsRoute,
    },
    { initialUrl: path },
  )
}

describe('stats route', () => {
  it('shows the stored record', async () => {
    useMetaStore.getState().recordMatch({
      mode: 'tap',
      opponent: 'rookie',
      winner: 0,
      rounds: 2,
      damageDealt: 100,
      damageTaken: 0,
      endedAt: 1,
    })
    await renderAt('/stats')

    expect(screen.getByText('Win vs Rookie AI')).toBeOnTheScreen()
  })

  it('Back returns to the menu', async () => {
    await renderAt('/stats')

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }))

    expect(screen.getByText('home')).toBeOnTheScreen()
  })
})

describe('settings route', () => {
  it('writes the Sound switch to the stored settings', async () => {
    await renderAt('/settings')

    await fireEvent(
      screen.getByRole('switch', { name: 'Sound' }),
      'valueChange',
      false,
    )

    expect(useMetaStore.getState().settings.sound).toBe(false)
  })

  it('resets the stored stats after the confirm', async () => {
    useMetaStore.getState().recordMatch({
      mode: 'guess',
      opponent: 'hotseat',
      winner: 1,
      rounds: 3,
      damageDealt: 40,
      damageTaken: 100,
      endedAt: 1,
    })
    await renderAt('/settings')

    await fireEvent.press(screen.getByRole('button', { name: 'Reset stats' }))
    expect(screen.getByText('Reset all stats?')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Reset stats' }))

    expect(useMetaStore.getState().stats).toEqual(emptyStats())
  })

  it('Back returns to the menu', async () => {
    await renderAt('/settings')

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }))

    expect(screen.getByText('home')).toBeOnTheScreen()
  })
})
