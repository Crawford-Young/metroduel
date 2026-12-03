import { adConfigFromEnv } from '@/lib/ads/config'
import { createAdsController } from '@/lib/ads/controller'

const mockLibLoads = { count: 0 }

jest.mock('react-native-google-mobile-ads', () => {
  mockLibLoads.count += 1
  return {}
})

describe('ads with no configured IDs (dev, CI, Jest, Maestro)', () => {
  const KEYS = [
    'EXPO_PUBLIC_ADMOB_IOS_APP_ID',
    'EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID',
    'EXPO_PUBLIC_ADMOB_REWARDED_ID',
  ] as const
  const saved = KEYS.map((key) => process.env[key])

  beforeEach(() => KEYS.forEach((key) => delete process.env[key]))
  afterEach(() =>
    KEYS.forEach((key, i) => {
      if (saved[i] !== undefined) process.env[key] = saved[i]
    }),
  )

  it('never evaluates the ads library, through every controller entry point', async () => {
    const ads = createAdsController(adConfigFromEnv())
    await ads.start()
    await ads.openPrivacyOptions()
    await ads.showInterstitial()
    await ads.showRewarded()
    expect(ads.enabled).toBe(false)
    expect(mockLibLoads.count).toBe(0)
  })
})
