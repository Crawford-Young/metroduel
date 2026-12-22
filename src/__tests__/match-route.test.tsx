import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from 'expo-router/testing-library'
import { Text } from 'react-native'

import MatchRoute from '@/app/match'
import type { MatchScreenProps } from '@/components/match/match-screen'
import { DEFAULT_SETTINGS, useMetaStore } from '@/hooks/useMetaStore'
import { appAds } from '@/lib/ads/app-ads'
import { emptyStats, type MatchRecord } from '@/lib/meta/stats'

const mockPlay = jest.fn()
const mockImpact = jest.fn(async (_style: string) => {})
const mockMatchScreen = jest.fn<void, [MatchScreenProps]>()

// The native click, below the route's sound gate.
jest.mock('@/hooks/useTempoPlayback', () => ({
  useTempoPlayback: () => ({ play: mockPlay }),
}))

jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light' },
  impactAsync: (style: string) => mockImpact(style),
}))

// Only the route's wiring is under test: the stand-in exposes each prop.
jest.mock('@/components/match/match-screen', () => {
  const { Pressable } =
    jest.requireActual<typeof import('react-native')>('react-native')
  return {
    MatchScreen: (props: MatchScreenProps): React.JSX.Element => {
      mockMatchScreen(props)
      const { play } = props.useTempoPlaybackImpl()
      const vibrate = props.useTapHapticImpl()
      return (
        <>
          <Pressable testID="listen" onPress={() => play(120, 4)} />
          <Pressable testID="tap" onPress={vibrate} />
          <Pressable testID="exit" onPress={props.onExit} />
        </>
      )
    },
  }
})

const defeat: MatchRecord = {
  mode: 'tap',
  opponent: 'rookie',
  winner: 1,
  rounds: 3,
  damageDealt: 40,
  damageTaken: 100,
  endedAt: 1,
}

beforeEach(() => {
  jest.clearAllMocks()
  useMetaStore.setState({
    stats: emptyStats(),
    settings: DEFAULT_SETTINGS,
    pendingMatch: undefined,
  })
})

// renderRouter switches to fake timers.
afterEach(() => jest.useRealTimers())

async function renderMatch(): Promise<MatchScreenProps> {
  await renderRouter(
    { index: () => <Text>home</Text>, match: MatchRoute },
    { initialUrl: '/match' },
  )
  return mockMatchScreen.mock.lastCall![0]
}

describe('match route', () => {
  it('plays the click while Sound is on', async () => {
    await renderMatch()

    await fireEvent.press(screen.getByTestId('listen'))

    expect(mockPlay).toHaveBeenCalledWith(120, 4)
  })

  it('plays nothing while Sound is off', async () => {
    useMetaStore.getState().updateSettings({ sound: false })
    await renderMatch()

    await fireEvent.press(screen.getByTestId('listen'))

    expect(mockPlay).not.toHaveBeenCalled()
  })

  it('vibrates lightly on a tap while Haptics is on', async () => {
    await renderMatch()

    await fireEvent.press(screen.getByTestId('tap'))

    expect(mockImpact).toHaveBeenCalledTimes(1)
    expect(mockImpact).toHaveBeenCalledWith('light')
  })

  it('does not vibrate while Haptics is off', async () => {
    useMetaStore.getState().updateSettings({ haptics: false })
    await renderMatch()

    await fireEvent.press(screen.getByTestId('tap'))

    expect(mockImpact).not.toHaveBeenCalled()
  })

  it('onPending saves a defeat without counting it', async () => {
    const { onPending } = await renderMatch()

    await act(async () => onPending(defeat))

    expect(useMetaStore.getState().pendingMatch).toEqual(defeat)
    expect(useMetaStore.getState().stats).toEqual(emptyStats())
  })

  it('onRecord counts the match and clears the pending one', async () => {
    const { onPending, onRecord } = await renderMatch()

    await act(async () => onPending(defeat))
    await act(async () => onRecord(defeat))

    expect(useMetaStore.getState().stats.matchesPlayed).toBe(1)
    expect(useMetaStore.getState().pendingMatch).toBeUndefined()
  })

  it('passes the stored stats and the app ads', async () => {
    useMetaStore.getState().recordMatch(defeat)
    const props = await renderMatch()

    expect(props.stats).toBe(useMetaStore.getState().stats)
    expect(props.ads).toBe(appAds)
  })

  it('leaving returns to the menu', async () => {
    await renderMatch()

    await fireEvent.press(screen.getByTestId('exit'))

    expect(screen.getByText('home')).toBeOnTheScreen()
  })
})
