/**
 * The narrow slice of react-native-google-mobile-ads that MetroDuel uses.
 * The controller only talks to this interface; loadAdsSdk() is the one
 * place that imports the library, and only when ads are configured.
 */

export interface ConsentSnapshot {
  /**
   * From the SDK: UMP says ads may be requested (consent given, or not
   * required). From the controller's start() and openPrivacyOptions(): that,
   * and the SDK has also initialized, so an ad can really be tried.
   */
  readonly canRequestAds: boolean
  /** The settings screen must offer a "privacy options" row. */
  readonly privacyOptionsRequired: boolean
}

export type FullScreenAdEvent = 'loaded' | 'earned' | 'closed' | 'error'

export interface FullScreenAd {
  readonly load: () => void
  readonly show: () => Promise<void>
  /** Releases the native ad instance and its event subscription. */
  readonly destroy: () => void
  /** Returns an unsubscribe function. */
  readonly on: (event: FullScreenAdEvent, listener: () => void) => () => void
}

export interface AdsSdk {
  readonly gatherConsent: () => Promise<ConsentSnapshot>
  readonly showPrivacyOptions: () => Promise<ConsentSnapshot>
  readonly initialize: () => Promise<void>
  readonly createInterstitial: (unitId: string) => FullScreenAd
  readonly createRewarded: (unitId: string) => FullScreenAd
}

export async function loadAdsSdk(): Promise<AdsSdk> {
  // An inline require, not a top-level import: the library (and its native
  // module) is evaluated only when ads are configured and this runs.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const lib: typeof import('react-native-google-mobile-ads') = require('react-native-google-mobile-ads')
  const { AdEventType, AdsConsent, AdsConsentPrivacyOptionsRequirementStatus } =
    lib

  const snapshot = (info: {
    readonly canRequestAds: boolean
    readonly privacyOptionsRequirementStatus: string
  }): ConsentSnapshot => ({
    canRequestAds: info.canRequestAds,
    privacyOptionsRequired:
      info.privacyOptionsRequirementStatus ===
      AdsConsentPrivacyOptionsRequirementStatus.REQUIRED,
  })

  return {
    gatherConsent: async () => snapshot(await AdsConsent.gatherConsent()),
    showPrivacyOptions: async () =>
      snapshot(await AdsConsent.showPrivacyOptionsForm()),
    initialize: async () => {
      await lib.default().initialize()
    },
    createInterstitial: (unitId) => {
      const ad = lib.InterstitialAd.createForAdRequest(unitId)
      const events = {
        loaded: AdEventType.LOADED,
        closed: AdEventType.CLOSED,
        error: AdEventType.ERROR,
      } as const
      return {
        load: () => ad.load(),
        show: () => ad.show(),
        destroy: () => ad.destroy(),
        // Interstitials never grant a reward, so 'earned' never fires.
        on: (event, listener) =>
          event === 'earned'
            ? () => undefined
            : ad.addAdEventListener(events[event], listener),
      }
    },
    createRewarded: (unitId) => {
      const ad = lib.RewardedAd.createForAdRequest(unitId)
      const events = {
        loaded: lib.RewardedAdEventType.LOADED,
        earned: lib.RewardedAdEventType.EARNED_REWARD,
        closed: AdEventType.CLOSED,
        error: AdEventType.ERROR,
      } as const
      return {
        load: () => ad.load(),
        show: () => ad.show(),
        destroy: () => ad.destroy(),
        on: (event, listener) => ad.addAdEventListener(events[event], listener),
      }
    },
  }
}
