import { adConfigFromEnv } from './config'
import { createAdsController, type AdsController } from './controller'

/** The post-match interstitial plays after every Nth finished match. */
export const INTERSTITIAL_EVERY_N_MATCHES = 3

export interface AppAds extends AdsController {
  /** The next showPostMatchInterstitial() will try to show an ad. */
  readonly isInterstitialDue: () => boolean
  /**
   * Call once per finished match, on leaving the victory screen. Shows an
   * interstitial on every Nth call; resolves true only if one was shown.
   */
  readonly showPostMatchInterstitial: () => Promise<boolean>
}

/**
 * Adds the app's interstitial cadence to a controller. Consent and SDK state
 * stay in the controller alone: canShowAds is its answer, not a copy.
 */
export function createAppAds(
  controller: AdsController,
  everyNMatches: number = INTERSTITIAL_EVERY_N_MATCHES,
): AppAds {
  let finishedMatches = 0
  const isInterstitialDue = (): boolean =>
    controller.canShowAds() && (finishedMatches + 1) % everyNMatches === 0

  return {
    enabled: controller.enabled,
    canShowAds: () => controller.canShowAds(),
    start: () => controller.start(),
    currentConsent: () => controller.currentConsent(),
    openPrivacyOptions: () => controller.openPrivacyOptions(),
    showInterstitial: () => controller.showInterstitial(),
    showRewarded: () => controller.showRewarded(),
    isInterstitialDue,
    showPostMatchInterstitial: async () => {
      finishedMatches += 1
      if (finishedMatches % everyNMatches !== 0) return false
      return controller.showInterstitial()
    },
  }
}

/** The app's one ads instance; the root layout calls start(). */
export const appAds: AppAds = createAppAds(
  createAdsController(adConfigFromEnv()),
)
