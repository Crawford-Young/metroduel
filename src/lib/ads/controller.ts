import type { AdConfig } from './config'
import {
  loadAdsSdk,
  type AdsSdk,
  type ConsentSnapshot,
  type FullScreenAd,
} from './sdk'

/** Give up on an ad that hasn't loaded by then, so a match never stalls on one. */
export const AD_LOAD_TIMEOUT_MS = 8000

export const NO_CONSENT: ConsentSnapshot = {
  canRequestAds: false,
  privacyOptionsRequired: false,
}

export interface AdsController {
  readonly enabled: boolean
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

function play(ad: FullScreenAd, timeoutMs: number): Promise<PlayOutcome> {
  return new Promise((resolve) => {
    let earned = false
    let shown = false
    let done = false
    const unsubscribers: (() => void)[] = []
    const finish = (): void => {
      if (done) return
      done = true
      clearTimeout(timer)
      unsubscribers.forEach((unsubscribe) => unsubscribe())
      resolve({ shown, earned })
    }
    const timer = setTimeout(finish, timeoutMs)
    unsubscribers.push(
      ad.on('loaded', () => {
        clearTimeout(timer)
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
): AdsController {
  if (!config.enabled) return OFF_CONTROLLER

  let sdk: AdsSdk | null = null
  let consent: ConsentSnapshot = NO_CONSENT
  let initialized = false

  const settle = async (
    next: ConsentSnapshot,
    live: AdsSdk,
  ): Promise<ConsentSnapshot> => {
    consent = next
    if (next.canRequestAds && !initialized) {
      await live.initialize()
      initialized = true
    }
    return next
  }

  const withSdk = async (
    run: (live: AdsSdk) => Promise<ConsentSnapshot>,
  ): Promise<ConsentSnapshot> => {
    try {
      sdk ??= await loadSdk()
      return await run(sdk)
    } catch {
      return consent
    }
  }

  const showFullScreen = async (
    create: (live: AdsSdk) => FullScreenAd,
  ): Promise<PlayOutcome> => {
    if (!sdk || !consent.canRequestAds || !initialized)
      return { shown: false, earned: false }
    try {
      return await play(create(sdk), timeoutMs)
    } catch {
      return { shown: false, earned: false }
    }
  }

  return {
    enabled: true,
    start: () =>
      withSdk(async (live) => settle(await live.gatherConsent(), live)),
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
