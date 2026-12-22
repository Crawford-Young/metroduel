import {
  INTERSTITIAL_EVERY_N_MATCHES,
  appAds,
  createAppAds,
} from '@/lib/ads/app-ads'
import type { AdsOn } from '@/lib/ads/config'
import { createAdsController, type AdsController } from '@/lib/ads/controller'
import type { AdsSdk, ConsentSnapshot } from '@/lib/ads/sdk'

const ALLOWED: ConsentSnapshot = {
  canRequestAds: true,
  privacyOptionsRequired: false,
}
const DENIED: ConsentSnapshot = {
  canRequestAds: false,
  privacyOptionsRequired: true,
}

interface FakeController extends AdsController {
  readonly canShowAds: jest.Mock<boolean, []>
  readonly start: jest.Mock<Promise<ConsentSnapshot>, []>
  readonly currentConsent: jest.Mock<Promise<ConsentSnapshot>, []>
  readonly openPrivacyOptions: jest.Mock<Promise<ConsentSnapshot>, []>
  readonly showInterstitial: jest.Mock<Promise<boolean>, []>
  readonly showRewarded: jest.Mock<Promise<boolean>, []>
}

function fakeController(enabled: boolean, canShow = true): FakeController {
  return {
    enabled,
    canShowAds: jest.fn(() => enabled && canShow),
    start: jest.fn(async () => ALLOWED),
    currentConsent: jest.fn(async () => ALLOWED),
    openPrivacyOptions: jest.fn(async () => DENIED),
    showInterstitial: jest.fn(async () => true),
    showRewarded: jest.fn(async () => true),
  }
}

const ON: AdsOn = {
  enabled: true,
  iosAppId: 'app',
  interstitialId: 'int',
  rewardedId: 'rew',
}

/** Just enough SDK for consent + init; no ad is ever created. */
function sdk(overrides: Partial<AdsSdk> = {}): AdsSdk {
  return {
    gatherConsent: async () => ALLOWED,
    showPrivacyOptions: async () => DENIED,
    initialize: async () => undefined,
    createInterstitial: () => {
      throw new Error('unused')
    },
    createRewarded: () => {
      throw new Error('unused')
    },
    ...overrides,
  }
}

describe('createAppAds — can ads be shown', () => {
  it('asks the controller, which owns consent and the SDK start', async () => {
    const controller = fakeController(true, false)
    const ads = createAppAds(controller)
    expect(ads.canShowAds()).toBe(false)
    controller.canShowAds.mockReturnValue(true)
    expect(ads.canShowAds()).toBe(true)
  })

  it('says yes once consent is gathered and the SDK has started', async () => {
    const ads = createAppAds(createAdsController(ON, async () => sdk()))
    expect(ads.canShowAds()).toBe(false)
    await expect(ads.start()).resolves.toEqual(ALLOWED)
    expect(ads.canShowAds()).toBe(true)
  })

  it('says no when consent was given but the SDK failed to start', async () => {
    const failing = sdk({
      initialize: async () => {
        throw new Error('init failed')
      },
    })
    const ads = createAppAds(createAdsController(ON, async () => failing))
    await expect(ads.start()).resolves.toEqual({
      ...ALLOWED,
      canRequestAds: false,
    })
    expect(ads.canShowAds()).toBe(false)
  })

  it('follows a consent change made from the privacy options', async () => {
    const ads = createAppAds(createAdsController(ON, async () => sdk()))
    await ads.start()
    await expect(ads.openPrivacyOptions()).resolves.toEqual(DENIED)
    await expect(ads.currentConsent()).resolves.toEqual(DENIED)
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

  it('says in advance whether leaving will try an interstitial', async () => {
    const ads = createAppAds(fakeController(true), 2)
    const due: boolean[] = []
    for (let i = 0; i < 4; i++) {
      due.push(ads.isInterstitialDue())
      await ads.showPostMatchInterstitial()
    }
    expect(due).toEqual([false, true, false, true])
  })

  it('never says an interstitial is due when ads cannot show', async () => {
    const ads = createAppAds(fakeController(true, false), 1)
    expect(ads.isInterstitialDue()).toBe(false)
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
    expect(appAds.isInterstitialDue()).toBe(false)
    for (let i = 0; i < INTERSTITIAL_EVERY_N_MATCHES; i++) {
      await expect(appAds.showPostMatchInterstitial()).resolves.toBe(false)
    }
  })
})
