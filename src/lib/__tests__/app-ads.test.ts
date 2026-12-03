import {
  INTERSTITIAL_EVERY_N_MATCHES,
  appAds,
  createAppAds,
} from '@/lib/ads/app-ads'
import type { AdsController } from '@/lib/ads/controller'
import type { ConsentSnapshot } from '@/lib/ads/sdk'

const ALLOWED: ConsentSnapshot = {
  canRequestAds: true,
  privacyOptionsRequired: false,
}
const DENIED: ConsentSnapshot = {
  canRequestAds: false,
  privacyOptionsRequired: true,
}

interface FakeController extends AdsController {
  readonly start: jest.Mock<Promise<ConsentSnapshot>, []>
  readonly openPrivacyOptions: jest.Mock<Promise<ConsentSnapshot>, []>
  readonly showInterstitial: jest.Mock<Promise<boolean>, []>
  readonly showRewarded: jest.Mock<Promise<boolean>, []>
}

function fakeController(
  enabled: boolean,
  consent: ConsentSnapshot = ALLOWED,
): FakeController {
  return {
    enabled,
    start: jest.fn(async () => consent),
    openPrivacyOptions: jest.fn(async () => DENIED),
    showInterstitial: jest.fn(async () => true),
    showRewarded: jest.fn(async () => true),
  }
}

describe('createAppAds — can ads be shown', () => {
  it('says no before consent has been gathered', () => {
    expect(createAppAds(fakeController(true)).canShowAds()).toBe(false)
  })

  it('says yes once start() reports that ads may be requested', async () => {
    const ads = createAppAds(fakeController(true))
    await expect(ads.start()).resolves.toEqual(ALLOWED)
    expect(ads.canShowAds()).toBe(true)
  })

  it('says no when consent was refused', async () => {
    const ads = createAppAds(fakeController(true, DENIED))
    await ads.start()
    expect(ads.canShowAds()).toBe(false)
  })

  it('says no when ads are off, whatever the snapshot', async () => {
    const ads = createAppAds(fakeController(false))
    await ads.start()
    expect(ads.canShowAds()).toBe(false)
  })

  it('follows a consent change made from the privacy options', async () => {
    const ads = createAppAds(fakeController(true))
    await ads.start()
    await expect(ads.openPrivacyOptions()).resolves.toEqual(DENIED)
    expect(ads.canShowAds()).toBe(false)
  })
})

describe('createAppAds — delegation', () => {
  it('exposes the controller flag and its rewarded ad', async () => {
    const controller = fakeController(true)
    const ads = createAppAds(controller)
    expect(ads.enabled).toBe(true)
    await expect(ads.showRewarded()).resolves.toBe(true)
    expect(controller.showRewarded).toHaveBeenCalledTimes(1)
  })

  it('shows a direct interstitial when asked', async () => {
    const controller = fakeController(true)
    await expect(createAppAds(controller).showInterstitial()).resolves.toBe(
      true,
    )
    expect(controller.showInterstitial).toHaveBeenCalledTimes(1)
  })
})

describe('createAppAds — post-match interstitial cadence', () => {
  it('is every third finished match', () => {
    expect(INTERSTITIAL_EVERY_N_MATCHES).toBe(3)
  })

  it('shows one interstitial per N finished matches, on the Nth', async () => {
    const controller = fakeController(true)
    const ads = createAppAds(controller, 2)
    const shown: boolean[] = []
    for (let i = 0; i < 5; i++)
      shown.push(await ads.showPostMatchInterstitial())

    expect(shown).toEqual([false, true, false, true, false])
    expect(controller.showInterstitial).toHaveBeenCalledTimes(2)
  })

  it('uses the default cadence', async () => {
    const controller = fakeController(true)
    const ads = createAppAds(controller)
    for (let i = 0; i < INTERSTITIAL_EVERY_N_MATCHES; i++) {
      await ads.showPostMatchInterstitial()
    }
    expect(controller.showInterstitial).toHaveBeenCalledTimes(1)
  })
})

describe('appAds', () => {
  it('is off when no ad unit IDs are configured', async () => {
    expect(appAds.enabled).toBe(false)
    await appAds.start()
    expect(appAds.canShowAds()).toBe(false)
    for (let i = 0; i < INTERSTITIAL_EVERY_N_MATCHES; i++) {
      await expect(appAds.showPostMatchInterstitial()).resolves.toBe(false)
    }
  })
})
