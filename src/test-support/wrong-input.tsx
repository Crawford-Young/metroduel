/**
 * The whole app on fake native modules, for tests of a player who does the
 * wrong thing. Every route, hook, reducer and store is the real one; only the
 * storage bridge, sound, haptics, the ads SDK and timers are stand-ins.
 *
 * Import this before anything else from the app: its mocks are registered as
 * it loads.
 */
import '@/test-support/wrong-input-env'

import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from 'expo-router/testing-library'
import { AppState, type AppStateStatus } from 'react-native'

import NotFoundRoute from '@/app/+not-found'
import RootLayout from '@/app/_layout'
import HomeScreen from '@/app/index'
import MatchRoute from '@/app/match'
import SettingsRoute from '@/app/settings'
import StatsRoute from '@/app/stats'
import { ARMING_DELAY_MS } from '@/hooks/useArmed'
import {
  META_SCHEMA_VERSION,
  META_STORE_KEY,
  useMetaStore,
} from '@/hooks/useMetaStore'
import { appAds } from '@/lib/ads/app-ads'
import { resetClickSessionForTests } from '@/lib/audio/session'
import { setFontScale } from '@/test-support/font-scale'

// --- Native stand-ins ------------------------------------------------------

type Listener = () => void

interface FakeAd {
  readonly kind: 'interstitial' | 'rewarded'
  shown: number
  readonly emit: (event: string) => void
}

interface FakeContext {
  state: 'running' | 'suspended' | 'closed'
}

/** What the phone is doing; a test changes it, the stand-ins obey it. */
export const mockPhone = {
  disk: new Map<string, string>(),
  diskFull: false,
  diskUnreadable: false,
  /** Another app (a call) holds the sound: resume() is refused. */
  soundTaken: false,
  contexts: [] as FakeContext[],
  /** Start time in ms of every click scheduled while the sound was ours. */
  clicks: [] as number[],
  ads: [] as FakeAd[],
  privacyForms: 0,
}

jest.mock('@/global.css', () => ({}))

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light' },
}))

jest.mock('react-native-mmkv', () => ({
  createMMKV: () => ({
    getString: (key: string) => {
      if (mockPhone.diskUnreadable) throw new Error('Failed to read')
      return mockPhone.disk.get(key)
    },
    // The real bridge throws exactly this when the write fails.
    set: (key: string, value: string) => {
      if (mockPhone.diskFull) throw new Error('Failed to set value for key')
      mockPhone.disk.set(key, value)
    },
    remove: (key: string) => mockPhone.disk.delete(key),
  }),
}))

jest.mock('react-native-audio-api', () => {
  const param = {
    value: 0,
    setValueAtTime: () => undefined,
    linearRampToValueAtTime: () => undefined,
    exponentialRampToValueAtTime: () => undefined,
  }
  class AudioContext {
    state: FakeContext['state'] = 'suspended'
    destination = {}
    private readonly openedAt = Date.now()
    constructor() {
      mockPhone.contexts.push(this)
    }
    get currentTime(): number {
      return (Date.now() - this.openedAt) / 1000
    }
    async resume(): Promise<void> {
      if (mockPhone.soundTaken) {
        throw new Error('Failed to resume audio context.')
      }
      this.state = 'running'
    }
    async close(): Promise<void> {
      this.state = 'closed'
    }
    createOscillator(): unknown {
      return {
        type: 'sine',
        frequency: { ...param },
        connect: (node: unknown) => node,
        disconnect: () => undefined,
        stop: () => undefined,
        start: (when: number) => {
          if (!mockPhone.soundTaken) {
            mockPhone.clicks.push(Math.round(this.openedAt + when * 1000))
          }
        },
      }
    }
    createGain(): unknown {
      return {
        gain: { ...param },
        connect: (node: unknown) => node,
        disconnect: () => undefined,
      }
    }
  }
  return {
    AudioContext,
    AudioManager: {
      setAudioSessionOptions: () => undefined,
      setSystemOptions: () => undefined,
      setAudioSessionActivity: async () => true,
    },
  }
})

jest.mock('react-native-google-mobile-ads', () => {
  const consent = {
    canRequestAds: true,
    privacyOptionsRequirementStatus: 'REQUIRED',
  }
  const createAd = (kind: FakeAd['kind']) => (): unknown => {
    const listeners = new Map<string, Set<Listener>>()
    const ad: FakeAd = {
      kind,
      shown: 0,
      emit: (event) => listeners.get(event)?.forEach((listener) => listener()),
    }
    mockPhone.ads.push(ad)
    return {
      load: () => void Promise.resolve().then(() => ad.emit('loaded')),
      show: async () => {
        ad.shown += 1
      },
      destroy: () => undefined,
      addAdEventListener: (event: string, listener: Listener) => {
        const set = listeners.get(event) ?? new Set<Listener>()
        listeners.set(event, set.add(listener))
        return () => set.delete(listener)
      },
    }
  }
  return {
    __esModule: true,
    default: () => ({ initialize: async () => [] }),
    AdEventType: { LOADED: 'loaded', CLOSED: 'closed', ERROR: 'error' },
    RewardedAdEventType: { LOADED: 'loaded', EARNED_REWARD: 'earned' },
    AdsConsentPrivacyOptionsRequirementStatus: { REQUIRED: 'REQUIRED' },
    AdsConsent: {
      gatherConsent: async () => consent,
      showPrivacyOptionsForm: async () => {
        mockPhone.privacyForms += 1
        return consent
      },
    },
    InterstitialAd: { createForAdRequest: createAd('interstitial') },
    RewardedAd: { createForAdRequest: createAd('rewarded') },
  }
})

// --- Driving the app -------------------------------------------------------

/** A freshly installed app on a healthy phone. */
export async function resetPhone(): Promise<void> {
  mockPhone.disk.clear()
  mockPhone.diskFull = false
  mockPhone.diskUnreadable = false
  mockPhone.soundTaken = false
  mockPhone.contexts = []
  mockPhone.clicks = []
  mockPhone.ads = []
  mockPhone.privacyForms = 0
  resetClickSessionForTests()
  useMetaStore.setState(useMetaStore.getInitialState(), true)
  mockPhone.disk.clear()
  await setFontScale(1)
  appStateListeners.clear()
  AppState.currentState = 'active'
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((type, listener) => {
      if (type === 'change') appStateListeners.add(listener)
      return { remove: () => void appStateListeners.delete(listener) }
    })
}

/** Puts a save on disk exactly as text, damaged or not. */
export function putSave(text: string): void {
  mockPhone.disk.set(META_STORE_KEY, text)
}

export function saveOf(
  state: Record<string, unknown>,
  version: number = META_SCHEMA_VERSION,
): string {
  return JSON.stringify({ state, version })
}

/** Cold-starts the app: reads the disk, then draws the first screen. */
export async function launch(initialUrl = '/'): Promise<void> {
  await useMetaStore.persist.rehydrate()
  await renderRouter(
    {
      _layout: RootLayout,
      index: HomeScreen,
      match: MatchRoute,
      stats: StatsRoute,
      settings: SettingsRoute,
      '+not-found': NotFoundRoute,
    },
    { initialUrl },
  )
  await wait(0)
  await restartAdCadence()
}

/** The app counts exits for its ads across a whole test file; start over. */
async function restartAdCadence(): Promise<void> {
  await openAdSlot()
  const shown = appAds.showPostMatchInterstitial()
  await wait(0)
  await closeAd('interstitial')
  await shown
  mockPhone.ads.forEach((ad) => {
    ad.shown = 0
  })
}

export async function wait(ms: number): Promise<void> {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
  })
}

export const arm = (): Promise<void> => wait(ARMING_DELAY_MS)

type Element = ReturnType<typeof screen.getByRole>

export function button(name: string | RegExp, role = 'button'): Element {
  return screen.getByRole(role, { name })
}

export async function press(
  name: string | RegExp,
  role?: string,
): Promise<void> {
  await fireEvent.press(button(name, role))
}

/**
 * Two presses straight after each other at one spot. React commits between
 * native touches, so they are separate events. If the first press removed the
 * element the second reaches nothing; if it was reused, the new label gets it.
 */
export async function doublePress(target: Element): Promise<void> {
  await fireEvent.press(target)
  await fireEvent.press(target)
}

export async function tapPad(): Promise<void> {
  await fireEvent(button('Tap'), 'pressIn', {
    nativeEvent: { timestamp: performance.now() },
  })
}

/** Taps in time until the turn ends, at most `most` taps. Returns the count. */
export async function tapSteadily(
  intervalMs: number,
  most = 4,
): Promise<number> {
  let taps = 0
  while (taps < most && screen.queryByRole('button', { name: 'Tap' })) {
    if (taps > 0) await wait(intervalMs)
    await tapPad()
    taps += 1
  }
  return taps
}

/** Math.random() at its lowest: the target is 40 BPM and the AI plays it. */
export const TARGET_BPM = 40
export const EXACT_MS = 60_000 / TARGET_BPM
/** So far off that one round empties a health bar. */
export const HOPELESS_MS = 300

/** From match setup to an armed first turn. */
export async function startMatch(
  mode: 'Solo vs AI' | 'Hot-seat',
  kind: 'Tap the BPM' | 'Guess the BPM' = 'Tap the BPM',
): Promise<void> {
  await press(kind, 'radio')
  await press(mode, 'radio')
  jest.spyOn(Math, 'random').mockReturnValue(0)
  await press('Start match')
  await arm()
}

/** Long enough for any opponent; then the buttons that follow wake up. */
export async function aiAnswers(): Promise<void> {
  await wait(5_000)
  await arm()
}

/** Solo: a hopeless answer, then the AI's, so the match is lost. */
export async function loseSolo(): Promise<void> {
  await tapSteadily(HOPELESS_MS)
  await aiAnswers()
}

/** The app leaves the screen for a while and comes back. */
export async function awayFor(ms: number): Promise<void> {
  await emitAppState('inactive')
  await emitAppState('background')
  await wait(ms)
  await emitAppState('active')
}

const appStateListeners = new Set<(state: AppStateStatus) => void>()

async function emitAppState(state: AppStateStatus): Promise<void> {
  AppState.currentState = state
  await act(async () => {
    appStateListeners.forEach((listener) => listener(state))
  })
}

/** Whether the screen on top can be swiped away. */
export function canSwipeBack(): boolean {
  const screens = screen.root
    ? screen.root.queryAll(
        (node) =>
          node.type === 'RNSScreen' && node.props['aria-hidden'] !== true,
      )
    : []
  const top = screens.at(-1)
  if (!top) throw new Error('no screen is on top')
  return top.props.gestureEnabled !== false
}

export async function openAdSlot(): Promise<void> {
  while (!appAds.isInterstitialDue()) await appAds.showPostMatchInterstitial()
}

export async function closeAd(
  kind: FakeAd['kind'],
  earned = true,
): Promise<void> {
  const ad = mockPhone.ads
    .filter((each) => each.kind === kind && each.shown)
    .at(-1)
  if (!ad) throw new Error(`no ${kind} is on screen`)
  await act(async () => {
    if (earned && kind === 'rewarded') ad.emit('earned')
    ad.emit('closed')
  })
  await wait(0)
}

export function adsShown(kind: FakeAd['kind']): number {
  return mockPhone.ads
    .filter((ad) => ad.kind === kind)
    .reduce((sum, ad) => sum + ad.shown, 0)
}

export const played = (): number => useMetaStore.getState().stats.matchesPlayed

/** Every word on screen, for "never shows NaN". */
export function wordsOnScreen(): string {
  const words: string[] = []
  const walk = (node: unknown): void => {
    if (typeof node === 'string') words.push(node)
    else if (Array.isArray(node)) node.forEach(walk)
    else if (node && typeof node === 'object') {
      const { props, children } = node as {
        props?: { accessibilityLabel?: string; 'aria-hidden'?: boolean }
        children?: unknown
      }
      if (props?.['aria-hidden']) return
      if (props?.accessibilityLabel) words.push(props.accessibilityLabel)
      walk(children)
    }
  }
  walk(screen.toJSON())
  return words.join(' ')
}
