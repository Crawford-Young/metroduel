// Extends app.json with the AdMob config plugin.
//
// The Google Mobile Ads SDK is autolinked into every iOS build and crashes at
// launch without a GADApplicationIdentifier. With EXPO_PUBLIC_ADMOB_IOS_APP_ID
// unset (dev, CI, Maestro), use Google's published sample app ID so the build
// runs. The JS gate (src/lib/ads/config.ts) still keeps every ad code path off,
// since the ad unit IDs are unset too. A production build must set the real ID,
// so it fails on the builder without one.
const GOOGLE_SAMPLE_PUBLISHER = 'ca-app-pub-3940256099942544'
const GOOGLE_SAMPLE_IOS_APP_ID = `${GOOGLE_SAMPLE_PUBLISHER}~1458507581`
// An app ID has a ~. An ad unit ID has a / there, and is easy to paste by mistake.
const APP_ID_PATTERN = /^ca-app-pub-\d+~\d+$/

function resolveIosAppId() {
  const iosAppId = process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID?.trim()
  const isReal =
    APP_ID_PATTERN.test(iosAppId) &&
    !iosAppId.startsWith(GOOGLE_SAMPLE_PUBLISHER)
  // RELEASE_BUILD comes from the production profile in eas.json. Only the builder
  // is checked (EAS sets EAS_BUILD_RUNNER there): eas-cli also reads this file on
  // your machine, the first time before it has fetched the EAS variables.
  const isReleaseBuilder =
    process.env.RELEASE_BUILD && process.env.EAS_BUILD_RUNNER
  if (isReleaseBuilder && !isReal) {
    throw new Error(
      'EXPO_PUBLIC_ADMOB_IOS_APP_ID is unset, a Google sample ID or not an app ID. ' +
        'Set the real AdMob app ID in the production environment on EAS.',
    )
  }
  return iosAppId || GOOGLE_SAMPLE_IOS_APP_ID
}

module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    [
      'react-native-google-mobile-ads',
      {
        iosAppId: resolveIosAppId(),
        // Without this the ads SDK sends usage data at launch, before the
        // consent form is answered.
        delayAppMeasurementInit: true,
      },
    ],
  ],
})
