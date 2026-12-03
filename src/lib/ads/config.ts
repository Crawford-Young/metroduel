export interface AdsOff {
  readonly enabled: false
}

export interface AdsOn {
  readonly enabled: true
  readonly iosAppId: string
  readonly interstitialId: string
  readonly rewardedId: string
}

export type AdConfig = AdsOff | AdsOn

export interface AdEnv {
  readonly iosAppId?: string
  readonly interstitialId?: string
  readonly rewardedId?: string
}

const ADS_OFF: AdsOff = { enabled: false }

/** Ads are on only when every ID is set; one blank (or whitespace) ID turns them all off. */
export function resolveAdConfig(env: AdEnv): AdConfig {
  const iosAppId = env.iosAppId?.trim() ?? ''
  const interstitialId = env.interstitialId?.trim() ?? ''
  const rewardedId = env.rewardedId?.trim() ?? ''
  if (!iosAppId || !interstitialId || !rewardedId) return ADS_OFF
  return { enabled: true, iosAppId, interstitialId, rewardedId }
}

/**
 * Reads the EXPO_PUBLIC_ADMOB_* variables. Each is referenced literally so
 * Expo can inline it at build time.
 */
export function adConfigFromEnv(): AdConfig {
  return resolveAdConfig({
    iosAppId: process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID,
    interstitialId: process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID,
    rewardedId: process.env.EXPO_PUBLIC_ADMOB_REWARDED_ID,
  })
}
