import { AppState, type AppStateStatus } from 'react-native'

import type { AdConfig } from './config'
import {
  loadAdsSdk,
  type AdsSdk,
  type ConsentSnapshot,
  type FullScreenAd,
} from './sdk'

/** Give up on an ad that hasn't loaded by then, so a match never stalls on one. */
export const AD_LOAD_TIMEOUT_MS = 8000

/**
 * Give up on a shown ad that never reports closing, so a stuck ad can't strand
 * the player: it counts as not shown and is destroyed. A reward already earned
 * is kept, since the player may just have left the end card open. Only time in
 * the app counts, afresh on each return: an ad left for a while isn't stuck.
 */
export const AD_MAX_SHOW_MS = 120_000

export const NO_CONSENT: ConsentSnapshot = {
  canRequestAds: false,
  privacyOptionsRequired: false,
}

export interface AdsController {
  readonly enabled: boolean
  /** Consent allows ads and the SDK has started: a full-screen ad can be tried now. */
  readonly canShowAds: () => boolean
  /**
   * Runs the UMP consent flow, which may show a form, and starts the SDK if ads
   * are allowed. Safe to call again: overlapping calls share one run, and once
   * consent has been gathered only a failed SDK start is retried. Until then
   * (say, an offline launch) each call tries the flow again.
   */
  readonly start: () => Promise<ConsentSnapshot>
  /**
   * The consent snapshot, without running a flow or showing a form. Waits for
   * a start() in progress, or for the first one if none has been made yet (a
   * deep-linked screen's effects run before the root layout's).
   */
  readonly currentConsent: () => Promise<ConsentSnapshot>
  /** The settings consent row. Overlapping calls share one form. */
  readonly openPrivacyOptions: () => Promise<ConsentSnapshot>
  /** Post-victory interstitial. Resolves true if one was shown. */
  readonly showInterstitial: () => Promise<boolean>
  /** Second Wind. Resolves true only if the player earned the reward. */
  readonly showRewarded: () => Promise<boolean>
}

interface PlayOutcome {
  readonly shown: boolean
  readonly earned: boolean
}

function play(
  ad: FullScreenAd,
  timeoutMs: number,
  maxShowMs: number,
): Promise<PlayOutcome> {
  return new Promise((resolve) => {
    let earned = false
    let shown = false
    let done = false
    let showTimer: ReturnType<typeof setTimeout> | undefined
    const unsubscribers: (() => void)[] = []
    const finish = (): void => {
      if (done) return
      done = true
      clearTimeout(timer)
      clearTimeout(showTimer)
      unsubscribers.forEach((unsubscribe) => unsubscribe())
      ad.destroy()
      resolve({ shown, earned })
    }
    const timer = setTimeout(finish, timeoutMs)
    const limitShow = (state: AppStateStatus): void => {
      clearTimeout(showTimer)
      if (state === 'inactive' || state === 'background') return
      showTimer = setTimeout(() => {
        shown = false
        finish()
      }, maxShowMs)
    }
    unsubscribers.push(
      ad.on('loaded', () => {
        clearTimeout(timer)
        const appState = AppState.addEventListener('change', limitShow)
        unsubscribers.push(() => appState.remove())
        limitShow(AppState.currentState)
        shown = true
        ad.show().catch(() => {
          shown = false
          finish()
        })
      }),
      ad.on('earned', () => {
        earned = true
      }),
      ad.on('closed', finish),
      ad.on('error', () => {
        shown = false
        finish()
      }),
    )
    ad.load()
  })
}

const OFF_CONTROLLER: AdsController = {
  enabled: false,
  canShowAds: () => false,
  start: async () => NO_CONSENT,
  currentConsent: async () => NO_CONSENT,
  openPrivacyOptions: async () => NO_CONSENT,
  showInterstitial: async () => false,
  showRewarded: async () => false,
}

/**
 * With ads off, nothing here touches the ads SDK: the library is never even
 * imported. With ads on, every SDK failure degrades to "no ad", never a throw.
 */
export function createAdsController(
  config: AdConfig,
  loadSdk: () => Promise<AdsSdk> = loadAdsSdk,
  timeoutMs: number = AD_LOAD_TIMEOUT_MS,
  maxShowMs: number = AD_MAX_SHOW_MS,
): AdsController {
  if (!config.enabled) return OFF_CONTROLLER

  let sdk: AdsSdk | null = null
  let sdkLoading: Promise<AdsSdk> | null = null
  let consent: ConsentSnapshot = NO_CONSENT
  let initialized = false
  let initializing: Promise<void> | null = null
  let gathered = false
  let starting: Promise<ConsentSnapshot> | null = null
  let openingPrivacy: Promise<ConsentSnapshot> | null = null
  let markLaunched: () => void
  const launched = new Promise<void>((resolve) => {
    markLaunched = resolve
  })

  // Shared in-flight promises: overlapping calls (e.g. a StrictMode double
  // effect) load the SDK and initialize it once. A failure clears the promise
  // so a later call can retry.
  const getSdk = (): Promise<AdsSdk> => {
    sdkLoading ??= loadSdk().then(
      (live) => (sdk = live),
      (error: unknown) => {
        sdkLoading = null
        throw error
      },
    )
    return sdkLoading
  }

  const ensureInitialized = (live: AdsSdk): Promise<void> => {
    initializing ??= live.initialize().then(
      () => {
        initialized = true
      },
      (error: unknown) => {
        initializing = null
        throw error
      },
    )
    return initializing
  }

  /**
   * What callers see: consent as last settled, except that ads are reported
   * unavailable while init has not succeeded, so a screen never offers an ad
   * (Second Wind) that cannot be shown.
   */
  const snapshot = (): ConsentSnapshot =>
    consent.canRequestAds && !initialized
      ? { ...consent, canRequestAds: false }
      : consent

  /**
   * Consent can go down as well as up; ads stop as soon as it is withdrawn.
   * Overlapping flows (launch consent and the privacy form) each read the
   * shared UMP state when they complete, so the one that finishes last holds
   * the newest answer and wins, whatever order they were called in. A failed
   * flow writes nothing and resolves to the last known state. With nothing to
   * ask, it only makes sure an allowed SDK is initialized.
   */
  const settle = async (
    ask: ((live: AdsSdk) => Promise<ConsentSnapshot>) | null,
  ): Promise<ConsentSnapshot> => {
    try {
      const live = await getSdk()
      if (ask) consent = await ask(live)
      if (consent.canRequestAds) await ensureInitialized(live)
    } catch {
      // SDK, consent or init failure: fall through to the last known state.
    }
    return snapshot()
  }

  const gather = async (live: AdsSdk): Promise<ConsentSnapshot> => {
    const answer = await live.gatherConsent()
    gathered = true
    return answer
  }

  const start = (): Promise<ConsentSnapshot> => {
    starting ??= settle(gathered ? null : gather).finally(() => {
      starting = null
    })
    markLaunched()
    return starting
  }

  const openPrivacyOptions = (): Promise<ConsentSnapshot> => {
    openingPrivacy ??= settle((live) => live.showPrivacyOptions()).finally(
      () => {
        openingPrivacy = null
      },
    )
    return openingPrivacy
  }

  const currentConsent = async (): Promise<ConsentSnapshot> => {
    await launched
    return starting ?? snapshot()
  }

  const canShowAds = (): boolean =>
    sdk !== null && consent.canRequestAds && initialized

  const showFullScreen = async (
    create: (live: AdsSdk) => FullScreenAd,
  ): Promise<PlayOutcome> => {
    if (!sdk || !canShowAds()) return { shown: false, earned: false }
    try {
      return await play(create(sdk), timeoutMs, maxShowMs)
    } catch {
      return { shown: false, earned: false }
    }
  }

  return {
    enabled: true,
    canShowAds,
    start,
    currentConsent,
    openPrivacyOptions,
    showInterstitial: async () =>
      (
        await showFullScreen((live) =>
          live.createInterstitial(config.interstitialId),
        )
      ).shown,
    showRewarded: async () =>
      (await showFullScreen((live) => live.createRewarded(config.rewardedId)))
        .earned,
  }
}
