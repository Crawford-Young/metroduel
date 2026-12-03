import { resolveAdConfig, type AdsOn } from '@/lib/ads/config'
import {
  AD_LOAD_TIMEOUT_MS,
  NO_CONSENT,
  createAdsController,
} from '@/lib/ads/controller'
import type {
  AdsSdk,
  ConsentSnapshot,
  FullScreenAd,
  FullScreenAdEvent,
} from '@/lib/ads/sdk'

const ON: AdsOn = {
  enabled: true,
  iosAppId: 'app',
  interstitialId: 'int',
  rewardedId: 'rew',
}
const ALLOWED: ConsentSnapshot = {
  canRequestAds: true,
  privacyOptionsRequired: true,
}
const DENIED: ConsentSnapshot = {
  canRequestAds: false,
  privacyOptionsRequired: true,
}

interface FakeAd extends FullScreenAd {
  readonly unitId: string
  readonly emit: (event: FullScreenAdEvent) => void
  readonly listenerCount: () => number
}

function fakeAd(
  unitId: string,
  showImpl: () => Promise<void> = async () => undefined,
): FakeAd {
  const listeners = new Map<FullScreenAdEvent, Set<() => void>>()
  return {
    unitId,
    load: jest.fn(),
    show: jest.fn(showImpl),
    on: (event, listener) => {
      const set = listeners.get(event) ?? new Set()
      set.add(listener)
      listeners.set(event, set)
      return () => set.delete(listener)
    },
    emit: (event) => listeners.get(event)?.forEach((listener) => listener()),
    listenerCount: () =>
      [...listeners.values()].reduce((n, set) => n + set.size, 0),
  }
}

interface FakeSdk extends AdsSdk {
  readonly ads: FakeAd[]
}

function fakeSdk(
  overrides: Partial<AdsSdk> = {},
  showImpl?: () => Promise<void>,
): FakeSdk {
  const ads: FakeAd[] = []
  const make = (unitId: string): FakeAd => {
    const ad = fakeAd(unitId, showImpl)
    ads.push(ad)
    return ad
  }
  return {
    ads,
    gatherConsent: jest.fn(async () => ALLOWED),
    showPrivacyOptions: jest.fn(async () => ALLOWED),
    initialize: jest.fn(async () => undefined),
    createInterstitial: jest.fn(make),
    createRewarded: jest.fn(make),
    ...overrides,
  }
}

/** Lets pending promise callbacks run without advancing fake timers. */
const flush = (): Promise<void> =>
  new Promise(jest.requireActual('timers').setImmediate)

describe('ads off', () => {
  it('never loads the SDK and answers "no ad" everywhere', async () => {
    const loadSdk = jest.fn()
    const ads = createAdsController(resolveAdConfig({}), loadSdk)
    expect(ads.enabled).toBe(false)
    expect(await ads.start()).toEqual(NO_CONSENT)
    expect(await ads.openPrivacyOptions()).toEqual(NO_CONSENT)
    expect(await ads.showInterstitial()).toBe(false)
    expect(await ads.showRewarded()).toBe(false)
    expect(loadSdk).not.toHaveBeenCalled()
  })
})

describe('consent', () => {
  it('gathers consent, then initializes the SDK once', async () => {
    const sdk = fakeSdk()
    const ads = createAdsController(ON, async () => sdk)
    expect(ads.enabled).toBe(true)
    expect(await ads.start()).toEqual(ALLOWED)
    await ads.openPrivacyOptions()
    expect(sdk.initialize).toHaveBeenCalledTimes(1)
  })

  it('does not initialize or show ads without consent', async () => {
    const sdk = fakeSdk({ gatherConsent: jest.fn(async () => DENIED) })
    const ads = createAdsController(ON, async () => sdk)
    expect(await ads.start()).toEqual(DENIED)
    expect(sdk.initialize).not.toHaveBeenCalled()
    expect(await ads.showInterstitial()).toBe(false)
    expect(sdk.createInterstitial).not.toHaveBeenCalled()
  })

  it('starts the SDK when consent is granted later from settings', async () => {
    const sdk = fakeSdk({ gatherConsent: jest.fn(async () => DENIED) })
    const ads = createAdsController(ON, async () => sdk)
    await ads.start()
    expect(await ads.openPrivacyOptions()).toEqual(ALLOWED)
    expect(sdk.initialize).toHaveBeenCalledTimes(1)
  })

  it('degrades to the last known consent when the SDK fails', async () => {
    const failing = createAdsController(ON, async () => {
      throw new Error('no native module')
    })
    expect(await failing.start()).toEqual(NO_CONSENT)

    const sdk = fakeSdk({
      initialize: jest.fn(async () => {
        throw new Error('init failed')
      }),
    })
    const ads = createAdsController(ON, async () => sdk)
    expect(await ads.start()).toEqual(ALLOWED)
    // Consent was given but the SDK never started, so no ad is attempted.
    expect(await ads.showRewarded()).toBe(false)
    expect(sdk.createRewarded).not.toHaveBeenCalled()
  })

  it('shows nothing before start() has run', async () => {
    const sdk = fakeSdk()
    const ads = createAdsController(ON, async () => sdk)
    expect(await ads.showInterstitial()).toBe(false)
    expect(sdk.createInterstitial).not.toHaveBeenCalled()
  })
})

describe('full-screen ads', () => {
  async function started(
    sdk: FakeSdk,
  ): Promise<ReturnType<typeof createAdsController>> {
    const ads = createAdsController(ON, async () => sdk)
    await ads.start()
    return ads
  }

  afterEach(() => jest.useRealTimers())

  it('shows the interstitial for its unit and resolves true once closed', async () => {
    const sdk = fakeSdk()
    const ads = await started(sdk)
    const result = ads.showInterstitial()
    await flush()
    const [ad] = sdk.ads
    expect(ad.unitId).toBe('int')
    expect(ad.load).toHaveBeenCalled()
    ad.emit('loaded')
    expect(ad.show).toHaveBeenCalled()
    ad.emit('closed')
    expect(await result).toBe(true)
    expect(ad.listenerCount()).toBe(0)
  })

  it('grants Second Wind only when the reward was earned', async () => {
    const sdk = fakeSdk()
    const ads = await started(sdk)

    const earned = ads.showRewarded()
    await flush()
    expect(sdk.ads[0].unitId).toBe('rew')
    sdk.ads[0].emit('loaded')
    sdk.ads[0].emit('earned')
    sdk.ads[0].emit('closed')
    expect(await earned).toBe(true)

    const skipped = ads.showRewarded()
    await flush()
    sdk.ads[1].emit('loaded')
    sdk.ads[1].emit('closed')
    expect(await skipped).toBe(false)
  })

  it('resolves false on a load error', async () => {
    const sdk = fakeSdk()
    const ads = await started(sdk)
    const result = ads.showInterstitial()
    await flush()
    sdk.ads[0].emit('error')
    sdk.ads[0].emit('closed') // late events after finishing are ignored
    expect(await result).toBe(false)
  })

  it('resolves false when show() rejects', async () => {
    const sdk = fakeSdk({}, async () => {
      throw new Error('not ready')
    })
    const ads = await started(sdk)
    const result = ads.showRewarded()
    await flush()
    sdk.ads[0].emit('loaded')
    expect(await result).toBe(false)
  })

  it('keeps the first outcome when show() rejects after the ad closed', async () => {
    let rejectShow: (error: Error) => void = () => undefined
    const sdk = fakeSdk(
      {},
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectShow = reject
        }),
    )
    const ads = await started(sdk)
    const result = ads.showInterstitial()
    await flush()
    sdk.ads[0].emit('loaded')
    sdk.ads[0].emit('closed')
    rejectShow(new Error('late'))
    await flush()
    expect(await result).toBe(true)
  })

  it('resolves false if the ad never loads', async () => {
    jest.useFakeTimers()
    const sdk = fakeSdk()
    const ads = await started(sdk)
    const result = ads.showInterstitial()
    await flush()
    jest.advanceTimersByTime(AD_LOAD_TIMEOUT_MS)
    expect(await result).toBe(false)
    expect(sdk.ads[0].listenerCount()).toBe(0)
  })

  it('keeps showing a loaded ad past the load timeout', async () => {
    jest.useFakeTimers()
    const sdk = fakeSdk()
    const ads = await started(sdk)
    const result = ads.showInterstitial()
    await flush()
    sdk.ads[0].emit('loaded')
    jest.advanceTimersByTime(AD_LOAD_TIMEOUT_MS * 2)
    sdk.ads[0].emit('closed')
    expect(await result).toBe(true)
  })

  it('resolves false if creating the ad throws', async () => {
    const sdk = fakeSdk({
      createInterstitial: jest.fn(() => {
        throw new Error('bad unit')
      }),
    })
    const ads = await started(sdk)
    expect(await ads.showInterstitial()).toBe(false)
  })
})
