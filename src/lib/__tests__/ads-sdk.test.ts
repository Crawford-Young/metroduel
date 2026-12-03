import { createAdsController } from '@/lib/ads/controller'
import { loadAdsSdk } from '@/lib/ads/sdk'

interface MockAd {
  readonly load: jest.Mock
  readonly show: jest.Mock
  readonly destroy: jest.Mock
  readonly addAdEventListener: jest.Mock
}

const mockAd = (): MockAd => ({
  load: jest.fn(),
  show: jest.fn(async () => undefined),
  destroy: jest.fn(),
  addAdEventListener: jest.fn(() => jest.fn()),
})

const mockLib = {
  AdEventType: { LOADED: 'loaded', CLOSED: 'closed', ERROR: 'error' },
  RewardedAdEventType: {
    LOADED: 'rewarded_loaded',
    EARNED_REWARD: 'rewarded_earned_reward',
  },
  AdsConsentPrivacyOptionsRequirementStatus: {
    REQUIRED: 'REQUIRED',
    NOT_REQUIRED: 'NOT_REQUIRED',
  },
  AdsConsent: {
    gatherConsent: jest.fn(async () => ({
      canRequestAds: true,
      privacyOptionsRequirementStatus: 'REQUIRED',
    })),
    showPrivacyOptionsForm: jest.fn(async () => ({
      canRequestAds: false,
      privacyOptionsRequirementStatus: 'NOT_REQUIRED',
    })),
  },
  initialize: jest.fn(async () => []),
  interstitial: mockAd(),
  rewarded: mockAd(),
}

jest.mock('react-native-google-mobile-ads', () => ({
  __esModule: true,
  default: () => ({ initialize: mockLib.initialize }),
  AdEventType: mockLib.AdEventType,
  RewardedAdEventType: mockLib.RewardedAdEventType,
  AdsConsentPrivacyOptionsRequirementStatus:
    mockLib.AdsConsentPrivacyOptionsRequirementStatus,
  AdsConsent: mockLib.AdsConsent,
  InterstitialAd: { createForAdRequest: jest.fn(() => mockLib.interstitial) },
  RewardedAd: { createForAdRequest: jest.fn(() => mockLib.rewarded) },
}))

describe('loadAdsSdk', () => {
  it('maps UMP consent info to a snapshot', async () => {
    const sdk = await loadAdsSdk()
    expect(await sdk.gatherConsent()).toEqual({
      canRequestAds: true,
      privacyOptionsRequired: true,
    })
    expect(await sdk.showPrivacyOptions()).toEqual({
      canRequestAds: false,
      privacyOptionsRequired: false,
    })
  })

  it('treats an UNKNOWN privacy-options status as not required', async () => {
    mockLib.AdsConsent.gatherConsent.mockResolvedValueOnce({
      canRequestAds: false,
      privacyOptionsRequirementStatus: 'UNKNOWN',
    })
    const sdk = await loadAdsSdk()
    expect(await sdk.gatherConsent()).toEqual({
      canRequestAds: false,
      privacyOptionsRequired: false,
    })
  })

  it('initializes the Mobile Ads SDK', async () => {
    const sdk = await loadAdsSdk()
    await sdk.initialize()
    expect(mockLib.initialize).toHaveBeenCalled()
  })

  it('wires interstitial load/show/events, with no reward event', async () => {
    const { InterstitialAd } = jest.requireMock(
      'react-native-google-mobile-ads',
    )
    const sdk = await loadAdsSdk()
    const ad = sdk.createInterstitial('int-unit')
    expect(InterstitialAd.createForAdRequest).toHaveBeenCalledWith('int-unit')
    ad.load()
    await ad.show()
    ad.destroy()
    expect(mockLib.interstitial.load).toHaveBeenCalled()
    expect(mockLib.interstitial.show).toHaveBeenCalled()
    expect(mockLib.interstitial.destroy).toHaveBeenCalled()

    const listener = jest.fn()
    ad.on('loaded', listener)
    ad.on('closed', listener)
    ad.on('error', listener)
    expect(
      mockLib.interstitial.addAdEventListener.mock.calls.map(([type]) => type),
    ).toEqual(['loaded', 'closed', 'error'])
    const unsubscribe = ad.on('earned', listener)
    expect(mockLib.interstitial.addAdEventListener).toHaveBeenCalledTimes(3)
    expect(unsubscribe()).toBeUndefined()
  })

  it('wires rewarded load/show and maps all four events', async () => {
    const { RewardedAd } = jest.requireMock('react-native-google-mobile-ads')
    const sdk = await loadAdsSdk()
    const ad = sdk.createRewarded('rew-unit')
    expect(RewardedAd.createForAdRequest).toHaveBeenCalledWith('rew-unit')
    ad.load()
    await ad.show()
    ad.destroy()
    expect(mockLib.rewarded.load).toHaveBeenCalled()
    expect(mockLib.rewarded.show).toHaveBeenCalled()
    expect(mockLib.rewarded.destroy).toHaveBeenCalled()

    const listener = jest.fn()
    for (const event of ['loaded', 'earned', 'closed', 'error'] as const)
      ad.on(event, listener)
    expect(
      mockLib.rewarded.addAdEventListener.mock.calls.map(([type]) => type),
    ).toEqual(['rewarded_loaded', 'rewarded_earned_reward', 'closed', 'error'])
  })
})

describe('createAdsController with the real loader', () => {
  it('loads the library on first use when ads are configured', async () => {
    const ads = createAdsController({
      enabled: true,
      iosAppId: 'app',
      interstitialId: 'int',
      rewardedId: 'rew',
    })
    expect(await ads.start()).toEqual({
      canRequestAds: true,
      privacyOptionsRequired: true,
    })
    expect(mockLib.AdsConsent.gatherConsent).toHaveBeenCalled()
  })
})
