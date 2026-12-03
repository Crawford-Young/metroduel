// Extends app.json with the AdMob config plugin.
//
// The Google Mobile Ads SDK is autolinked into every iOS build and crashes at
// launch without a GADApplicationIdentifier. With EXPO_PUBLIC_ADMOB_IOS_APP_ID
// unset (dev, CI, Maestro), use Google's published sample app ID so the build
// runs. The JS gate (src/lib/ads/config.ts) still keeps every ad code path off,
// since the ad unit IDs are unset too. A release build must set the real ID.
const GOOGLE_SAMPLE_IOS_APP_ID = 'ca-app-pub-3940256099942544~1458507581'

module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    [
      'react-native-google-mobile-ads',
      {
        iosAppId:
          process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID?.trim() ||
          GOOGLE_SAMPLE_IOS_APP_ID,
      },
    ],
  ],
})
