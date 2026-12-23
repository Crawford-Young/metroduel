// app-ads.ts reads its unit IDs when it is first imported, so a test that needs
// the app with ads on must import this before anything else.
process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID = 'ca-app-pub-1111111111111111~1'
process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID =
  'ca-app-pub-1111111111111111/2222222222'
process.env.EXPO_PUBLIC_ADMOB_REWARDED_ID =
  'ca-app-pub-1111111111111111/3333333333'

export {}
