import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native'
import { AccessibilityInfo } from 'react-native'
import type { StateStorage } from 'zustand/middleware'

import { HumanTurn } from '@/components/match/human-turn'
import {
  SettingsScreen,
  type SettingsAds,
} from '@/components/settings/settings-screen'
import { ARMING_DELAY_MS } from '@/hooks/useArmed'
import { createMetaStore, type MetaStore } from '@/hooks/useMetaStore'
import { withSoundGate } from '@/hooks/useSoundGatedPlayback'
import type { TempoPlayback } from '@/hooks/useTempoPlayback'
import type { ConsentSnapshot } from '@/lib/ads/sdk'
import { emptyStats, type MatchRecord } from '@/lib/meta/stats'
import { setFontScale } from '@/test-support/font-scale'
import { setUpNativeStyles, styleOf } from '@/test-support/native-styles'

function memoryStorage(): StateStorage {
  const data = new Map<string, string>()
  return {
    getItem: (name) => data.get(name) ?? null,
    setItem: (name, value) => {
      data.set(name, value)
    },
    removeItem: (name) => {
      data.delete(name)
    },
  }
}

const NO_PRIVACY_ROW: ConsentSnapshot = {
  canRequestAds: true,
  privacyOptionsRequired: false,
}
const PRIVACY_ROW: ConsentSnapshot = {
  canRequestAds: true,
  privacyOptionsRequired: true,
}

function fakeAds(snapshot: ConsentSnapshot = NO_PRIVACY_ROW): SettingsAds & {
  currentConsent: jest.Mock
  openPrivacyOptions: jest.Mock
} {
  return {
    currentConsent: jest.fn(async () => snapshot),
    openPrivacyOptions: jest.fn(async () => snapshot),
  }
}

/** The settings route's wiring, against a store the test owns. */
function BoundSettings({
  store,
  ads = fakeAds(),
}: {
  readonly store: MetaStore
  readonly ads?: SettingsAds
}): React.JSX.Element {
  const settings = store((state) => state.settings)
  return (
    <SettingsScreen
      settings={settings}
      onChangeSettings={store.getState().updateSettings}
      onResetStats={store.getState().resetStats}
      ads={ads}
      onBack={jest.fn()}
    />
  )
}

/** Renders and lets the mount-time consent lookup settle. */
async function renderSettings(ui: React.ReactElement): Promise<void> {
  await render(ui)
  await act(async () => undefined)
}

const win: MatchRecord = {
  mode: 'tap',
  opponent: 'rookie',
  winner: 0,
  rounds: 3,
  damageDealt: 100,
  damageTaken: 20,
  endedAt: 1,
}

describe('SettingsScreen — toggles', () => {
  it('shows Sound and Haptics as switches reflecting the settings', async () => {
    await renderSettings(
      <SettingsScreen
        settings={{ sound: true, haptics: false }}
        onChangeSettings={jest.fn()}
        onResetStats={jest.fn()}
        ads={fakeAds()}
        onBack={jest.fn()}
      />,
    )

    expect(screen.getByRole('switch', { name: 'Sound' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Haptics' })).not.toBeChecked()
  })

  it('tells VoiceOver each switch’s role, state, label and hint', async () => {
    await renderSettings(
      <SettingsScreen
        settings={{ sound: true, haptics: false }}
        onChangeSettings={jest.fn()}
        onResetStats={jest.fn()}
        ads={fakeAds()}
        onBack={jest.fn()}
      />,
    )

    for (const [id, name, checked, hint] of [
      ['settings-sound', 'Sound', true, /^Metronome clicks\./],
      ['settings-haptics', 'Haptics', false, /^Vibrates on each tap\.$/],
    ] as const) {
      const toggle = screen.getByTestId(id)
      expect(toggle).toHaveProp('accessibilityRole', 'switch')
      expect(toggle).toHaveProp('accessibilityLabel', name)
      expect(toggle).toHaveProp('accessibilityState', { checked })
      expect(toggle).toHaveProp(
        'accessibilityHint',
        expect.stringMatching(hint),
      )
    }
  })

  it('reports each toggle as a one-key settings patch', async () => {
    const onChangeSettings = jest.fn()
    await renderSettings(
      <SettingsScreen
        settings={{ sound: true, haptics: true }}
        onChangeSettings={onChangeSettings}
        onResetStats={jest.fn()}
        ads={fakeAds()}
        onBack={jest.fn()}
      />,
    )

    await fireEvent(
      screen.getByRole('switch', { name: 'Sound' }),
      'valueChange',
      false,
    )
    await fireEvent(
      screen.getByRole('switch', { name: 'Haptics' }),
      'valueChange',
      false,
    )

    expect(onChangeSettings).toHaveBeenNthCalledWith(1, { sound: false })
    expect(onChangeSettings).toHaveBeenNthCalledWith(2, { haptics: false })
  })

  it('persists both toggles across a relaunch', async () => {
    const storage = memoryStorage()
    await renderSettings(<BoundSettings store={createMetaStore(storage)} />)

    await fireEvent(
      screen.getByRole('switch', { name: 'Sound' }),
      'valueChange',
      false,
    )
    await fireEvent(
      screen.getByRole('switch', { name: 'Haptics' }),
      'valueChange',
      false,
    )
    expect(screen.getByRole('switch', { name: 'Sound' })).not.toBeChecked()

    const relaunched = createMetaStore(storage)
    await relaunched.persist.rehydrate()
    expect(relaunched.getState().settings).toEqual({
      sound: false,
      haptics: false,
    })
  })
})

describe('SettingsScreen — sound reaches guess-mode playback', () => {
  /** Flips the Sound switch through `values`, then presses Listen in a guess turn. */
  async function listenAfterSettingSound(
    ...values: boolean[]
  ): Promise<jest.Mock> {
    const store = createMetaStore(memoryStorage())
    const play = jest.fn()
    // What the match route passes as useTempoPlaybackImpl.
    const useMatchPlayback = withSoundGate(
      (): TempoPlayback => ({ play }),
      () => store((state) => state.settings.sound),
    )

    await renderSettings(<BoundSettings store={store} />)
    for (const value of values) {
      await fireEvent(
        screen.getByRole('switch', { name: 'Sound' }),
        'valueChange',
        value,
      )
    }
    await screen.rerender(
      <HumanTurn
        player="You"
        mode="guess"
        target={120}
        handoff={false}
        onSubmit={jest.fn()}
        useTempoPlaybackImpl={useMatchPlayback}
        useTapHapticImpl={() => jest.fn()}
      />,
    )
    const listen = screen.getByRole('button', { name: /^Listen/ })
    await waitFor(() => expect(listen).toBeEnabled()) // it arms first
    await fireEvent.press(listen)
    return play
  }

  it('Listen plays nothing once Sound is switched off', async () => {
    const play = await listenAfterSettingSound(false)
    expect(play).not.toHaveBeenCalled()
  })

  it('Listen plays the tempo once Sound is back on', async () => {
    const play = await listenAfterSettingSound(false, true)
    expect(play).toHaveBeenCalledWith(120, expect.any(Number))
  })
})

describe('SettingsScreen — privacy options', () => {
  afterEach(() => jest.useRealTimers())

  it('hides the row when consent does not require it', async () => {
    const ads = fakeAds(NO_PRIVACY_ROW)
    await renderSettings(
      <BoundSettings store={createMetaStore(memoryStorage())} ads={ads} />,
    )

    expect(ads.currentConsent).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Privacy options' })).toBeNull()
  })

  it('shows the row when consent requires it, and opens the form on press', async () => {
    const ads = fakeAds(PRIVACY_ROW)
    await renderSettings(
      <BoundSettings store={createMetaStore(memoryStorage())} ads={ads} />,
    )

    await fireEvent.press(
      screen.getByRole('button', { name: 'Privacy options' }),
    )

    expect(ads.openPrivacyOptions).toHaveBeenCalledTimes(1)
  })

  it('sleeps while the form is open and for a moment after it closes', async () => {
    jest.useFakeTimers()
    const ads = fakeAds(PRIVACY_ROW)
    let closeForm: (snapshot: ConsentSnapshot) => void = () => undefined
    ads.openPrivacyOptions.mockReturnValueOnce(
      new Promise<ConsentSnapshot>((resolve) => (closeForm = resolve)),
    )
    await renderSettings(
      <BoundSettings store={createMetaStore(memoryStorage())} ads={ads} />,
    )
    const row = screen.getByRole('button', { name: 'Privacy options' })

    await fireEvent.press(row)
    expect(row).toBeDisabled()
    await act(async () => closeForm(PRIVACY_ROW))
    await act(() => jest.advanceTimersByTime(ARMING_DELAY_MS - 1))
    expect(row).toBeDisabled()
    await act(() => jest.advanceTimersByTime(1))
    expect(row).toBeEnabled()
  })

  it('follows the snapshot the privacy form returns', async () => {
    const ads = fakeAds(PRIVACY_ROW)
    ads.openPrivacyOptions.mockResolvedValueOnce(NO_PRIVACY_ROW)
    await renderSettings(
      <BoundSettings store={createMetaStore(memoryStorage())} ads={ads} />,
    )

    await fireEvent.press(
      screen.getByRole('button', { name: 'Privacy options' }),
    )
    await act(async () => undefined)

    expect(screen.queryByRole('button', { name: 'Privacy options' })).toBeNull()
  })
})

describe('SettingsScreen — reset stats', () => {
  it('asks first, and says the AI ladder re-locks', async () => {
    const onResetStats = jest.fn()
    await renderSettings(
      <SettingsScreen
        settings={{ sound: true, haptics: true }}
        onChangeSettings={jest.fn()}
        onResetStats={onResetStats}
        ads={fakeAds()}
        onBack={jest.fn()}
      />,
    )

    await fireEvent.press(screen.getByRole('button', { name: 'Reset stats' }))

    expect(onResetStats).not.toHaveBeenCalled()
    expect(
      screen.getByRole('header', { name: 'Reset all stats?' }),
    ).toBeOnTheScreen()
    expect(screen.getByText(/re-locks the AI ladder/)).toBeOnTheScreen()
  })

  it('Cancel keeps the stats', async () => {
    const store = createMetaStore(memoryStorage())
    store.getState().recordMatch(win)
    await renderSettings(<BoundSettings store={store} />)

    await fireEvent.press(screen.getByRole('button', { name: 'Reset stats' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByText(/re-locks the AI ladder/)).toBeNull()
    expect(store.getState().stats.matchesPlayed).toBe(1)
  })

  it('confirming clears the stats and keeps the settings', async () => {
    const store = createMetaStore(memoryStorage())
    store.getState().recordMatch(win)
    store.getState().updateSettings({ sound: false })
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockClear()
    await renderSettings(<BoundSettings store={store} />)

    await fireEvent.press(screen.getByRole('button', { name: 'Reset stats' }))
    expect(screen.getByText('Reset all stats?')).toBeOnTheScreen()
    expect(announce).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByRole('button', { name: 'Reset stats' }))

    expect(store.getState().stats).toEqual(emptyStats())
    expect(store.getState().settings.sound).toBe(false)
    expect(screen.queryByText(/re-locks the AI ladder/)).toBeNull()
    expect(screen.getByText('Stats cleared.')).toBeOnTheScreen()
    expect(announce).toHaveBeenCalledWith('Stats cleared.', { queue: true })
  })
})

describe('SettingsScreen — navigation', () => {
  it('goes back on Back', async () => {
    const onBack = jest.fn()
    await renderSettings(
      <SettingsScreen
        settings={{ sound: true, haptics: true }}
        onChangeSettings={jest.fn()}
        onResetStats={jest.fn()}
        ads={fakeAds()}
        onBack={onBack}
      />,
    )

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }))

    expect(onBack).toHaveBeenCalledTimes(1)
  })
})

describe('SettingsScreen — at large text', () => {
  setUpNativeStyles('components/settings/settings-screen.tsx')

  it('puts text beside its switch, or above it at accessibility text sizes', async () => {
    await setFontScale(1)
    await renderSettings(
      <BoundSettings store={createMetaStore(memoryStorage())} />,
    )
    const row = (): unknown =>
      styleOf(screen.getByTestId('settings-sound-row')).flexDirection

    expect(row()).toBe('row')
    await setFontScale(3)
    expect(row()).not.toBe('row')
  })

  it('scrolls the title with the page, so it never crowds a small screen', async () => {
    await renderSettings(
      <BoundSettings store={createMetaStore(memoryStorage())} />,
    )

    expect(
      within(screen.getByTestId('settings-scroll')).getByRole('header', {
        name: 'Settings',
      }),
    ).toBeOnTheScreen()
  })

  it('sizes the reset buttons by their labels, so the row can wrap', async () => {
    await renderSettings(
      <BoundSettings store={createMetaStore(memoryStorage())} />,
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Reset stats' }))

    for (const name of ['Cancel', 'Reset stats']) {
      const button = screen.getByRole('button', { name })
      // A zero basis (flex-1) would always "fit" and break the label mid-word.
      expect(styleOf(button).flexGrow).toBe(1)
      expect(styleOf(button).flexBasis).toBeUndefined()
      expect(styleOf(button).maxWidth).toBe('100%')
      expect(button.parent && styleOf(button.parent).flexWrap).toBe('wrap')
    }
  })
})
