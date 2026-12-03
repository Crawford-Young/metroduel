import { createAdsController, NO_CONSENT } from '@/lib/ads/controller'
import { loadAdsSdk } from '@/lib/ads/sdk.web'

describe('loadAdsSdk on web', () => {
  it('has no SDK to load', async () => {
    await expect(loadAdsSdk()).rejects.toThrow(/not available on web/)
  })

  it('leaves a configured controller with no ads rather than throwing', async () => {
    const ads = createAdsController(
      {
        enabled: true,
        iosAppId: 'app',
        interstitialId: 'int',
        rewardedId: 'rew',
      },
      loadAdsSdk,
    )
    await expect(ads.start()).resolves.toEqual(NO_CONSENT)
    await expect(ads.showRewarded()).resolves.toBe(false)
  })
})
