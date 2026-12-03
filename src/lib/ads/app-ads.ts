import { adConfigFromEnv } from './config'
import {
  NO_CONSENT,
  createAdsController,
  type AdsController,
} from './controller'
import type { ConsentSnapshot } from './sdk'

/** The post-match interstitial plays after every Nth finished match. */
export const INTERSTITIAL_EVERY_N_MATCHES = 3

export interface AppAds extends AdsController {
  /** Ads are on and the latest consent snapshot allows requesting them. */
  readonly canShowAds: () => boolean
  /**
   * Call once per finished match, on leaving the victory screen. Shows an
   * interstitial on every Nth call; resolves true only if one was shown.
   */
  readonly showPostMatchInterstitial: () => Promise<boolean>
}

/** Wraps a controller with the app's consent snapshot and interstitial cadence. */
export function createAppAds(
  controller: AdsController,
  everyNMatches: number = INTERSTITIAL_EVERY_N_MATCHES,
): AppAds {
  let consent: ConsentSnapshot = NO_CONSENT
  let finishedMatches = 0

  const track = async (
    pending: Promise<ConsentSnapshot>,
  ): Promise<ConsentSnapshot> => {
    consent = await pending
    return consent
  }

  return {
    enabled: controller.enabled,
    start: () => track(controller.start()),
    openPrivacyOptions: () => track(controller.openPrivacyOptions()),
    showInterstitial: () => controller.showInterstitial(),
    showRewarded: () => controller.showRewarded(),
    canShowAds: () => controller.enabled && consent.canRequestAds,
    showPostMatchInterstitial: async () => {
      finishedMatches += 1
      if (finishedMatches % everyNMatches !== 0) return false
      return controller.showInterstitial()
    },
  }
}

/** The app's one ads instance; start() runs once from the root layout. */
export const appAds: AppAds = createAppAds(
  createAdsController(adConfigFromEnv()),
)
