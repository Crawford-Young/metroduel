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
 * the player: it counts as not shown, with no reward, and is destroyed.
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
  /** Runs the UMP consent flow and starts the SDK if ads are allowed. Safe to call once at launch. */
  readonly start: () => Promise<ConsentSnapshot>
  /** The settings consent row. */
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
    unsubscribers.push(
      ad.on('loaded', () => {
        clearTimeout(timer)
        showTimer = setTimeout(() => {
          shown = false
          earned = false
          finish()
        }, maxShowMs)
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
  let starting: Promise<ConsentSnapshot> | null = null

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

  /** Consent can go down as well as up; ads stop as soon as it is withdrawn. */
  const settle = async (
    next: ConsentSnapshot,
    live: AdsSdk,
  ): Promise<ConsentSnapshot> => {
    consent = next
    if (next.canRequestAds) await ensureInitialized(live)
    return next
  }

  const withSdk = async (
    run: (live: AdsSdk) => Promise<ConsentSnapshot>,
  ): Promise<ConsentSnapshot> => {
    try {
      return await run(await getSdk())
    } catch {
      return consent
    }
  }

  const start = (): Promise<ConsentSnapshot> => {
    starting ??= withSdk(async (live) =>
      settle(await live.gatherConsent(), live),
    ).finally(() => {
      starting = null
    })
    return starting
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
    openPrivacyOptions: () =>
      withSdk(async (live) => settle(await live.showPrivacyOptions(), live)),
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
