import { AppState, type AppStateStatus } from 'react-native'

import { resolveAdConfig, type AdsOn } from '@/lib/ads/config'
import {
  AD_LOAD_TIMEOUT_MS,
  AD_MAX_SHOW_MS,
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
    destroy: jest.fn(),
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
    expect(await ads.currentConsent()).toEqual(NO_CONSENT)
    expect(await ads.openPrivacyOptions()).toEqual(NO_CONSENT)
    expect(await ads.showInterstitial()).toBe(false)
    expect(await ads.showRewarded()).toBe(false)
    expect(ads.canShowAds()).toBe(false)
    expect(loadSdk).not.toHaveBeenCalled()
  })
})

describe('canShowAds', () => {
  it('is false until consent is gathered and the SDK has started', async () => {
    const ads = createAdsController(ON, async () => fakeSdk())
    expect(ads.canShowAds()).toBe(false)
    await ads.start()
    expect(ads.canShowAds()).toBe(true)
  })

  it('is false when consent is refused', async () => {
    const sdk = fakeSdk({ gatherConsent: jest.fn(async () => DENIED) })
    const ads = createAdsController(ON, async () => sdk)
    await ads.start()
    expect(ads.canShowAds()).toBe(false)
  })

  it('is false when consent was given but the SDK failed to start', async () => {
    const sdk = fakeSdk({
      initialize: jest.fn(async () => {
        throw new Error('init failed')
      }),
    })
    const ads = createAdsController(ON, async () => sdk)
    // Ads are off until init succeeds, so the snapshot must not promise them.
    expect(await ads.start()).toEqual({ ...ALLOWED, canRequestAds: false })
    expect(ads.canShowAds()).toBe(false)
  })

  it('is false once consent is withdrawn from settings', async () => {
    const sdk = fakeSdk({ showPrivacyOptions: jest.fn(async () => DENIED) })
    const ads = createAdsController(ON, async () => sdk)
    await ads.start()
    await ads.openPrivacyOptions()
    expect(ads.canShowAds()).toBe(false)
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
    expect(await ads.start()).toEqual({ ...ALLOWED, canRequestAds: false })
    // Consent was given but the SDK never started, so no ad is attempted.
    expect(await ads.showRewarded()).toBe(false)
    expect(sdk.createRewarded).not.toHaveBeenCalled()
  })

  it('stops ads as soon as consent is withdrawn from settings', async () => {
    const sdk = fakeSdk({ showPrivacyOptions: jest.fn(async () => DENIED) })
    const ads = createAdsController(ON, async () => sdk)
    await ads.start()
    expect(await ads.openPrivacyOptions()).toEqual(DENIED)
    expect(await ads.showInterstitial()).toBe(false)
    expect(sdk.createInterstitial).not.toHaveBeenCalled()
  })

  it('shares one consent flow, SDK load and init across overlapping calls', async () => {
    const sdk = fakeSdk()
    const loadSdk = jest.fn(async () => sdk)
    const ads = createAdsController(ON, loadSdk)
    const [a, b] = await Promise.all([
      ads.start(),
      ads.start(),
      ads.openPrivacyOptions(),
    ])
    expect(a).toEqual(ALLOWED)
    expect(b).toEqual(ALLOWED)
    expect(loadSdk).toHaveBeenCalledTimes(1)
    expect(sdk.gatherConsent).toHaveBeenCalledTimes(1)
    expect(sdk.initialize).toHaveBeenCalledTimes(1)
  })

  it('does not gather consent again once a flow has succeeded', async () => {
    const sdk = fakeSdk({ showPrivacyOptions: jest.fn(async () => DENIED) })
    const ads = createAdsController(ON, async () => sdk)
    await ads.start()
    await ads.openPrivacyOptions()
    // The later call must not put the launch answer back over the revoke.
    expect(await ads.start()).toEqual(DENIED)
    expect(sdk.gatherConsent).toHaveBeenCalledTimes(1)
  })

  it('gathers consent again after a failed flow, e.g. an offline launch', async () => {
    const gatherConsent = jest
      .fn<Promise<ConsentSnapshot>, []>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(ALLOWED)
    const ads = createAdsController(ON, async () => fakeSdk({ gatherConsent }))
    expect(await ads.start()).toEqual(NO_CONSENT)
    expect(ads.canShowAds()).toBe(false)
    expect(await ads.start()).toEqual(ALLOWED)
    expect(ads.canShowAds()).toBe(true)
    expect(gatherConsent).toHaveBeenCalledTimes(2)
  })

  it('retries loading and initializing after a failure', async () => {
    const sdk = fakeSdk({
      initialize: jest
        .fn<Promise<void>, []>()
        .mockRejectedValueOnce(new Error('init failed'))
        .mockResolvedValue(undefined),
    })
    const loadSdk = jest
      .fn<Promise<AdsSdk>, []>()
      .mockRejectedValueOnce(new Error('no module'))
      .mockResolvedValue(sdk)
    const ads = createAdsController(ON, loadSdk)
    expect(await ads.start()).toEqual(NO_CONSENT)
    // init failed: consent known, but the snapshot reports ads unavailable
    expect(await ads.start()).toEqual({ ...ALLOWED, canRequestAds: false })
    expect(await ads.showInterstitial()).toBe(false)
    await ads.start()
    expect(sdk.initialize).toHaveBeenCalledTimes(2)
    const shown = ads.showInterstitial()
    await flush()
    sdk.ads[0].emit('loaded')
    sdk.ads[0].emit('closed')
    expect(await shown).toBe(true)
  })

  it('reports ads unavailable from settings too while init has failed', async () => {
    const sdk = fakeSdk({
      gatherConsent: jest.fn(async () => DENIED),
      initialize: jest.fn(async () => {
        throw new Error('init failed')
      }),
    })
    const ads = createAdsController(ON, async () => sdk)
    await ads.start()
    expect(await ads.openPrivacyOptions()).toEqual({
      ...ALLOWED,
      canRequestAds: false,
    })
    expect(ads.canShowAds()).toBe(false)
  })

  // Both native flows read the shared UMP consent state when they complete, so
  // whichever finishes last carries the newest answer, whatever the call order.
  it('lets a privacy-form revoke beat a start() that began later but finished first', async () => {
    let finishForm: (snapshot: ConsentSnapshot) => void = () => undefined
    const sdk = fakeSdk({
      showPrivacyOptions: jest.fn(
        () => new Promise<ConsentSnapshot>((resolve) => (finishForm = resolve)),
      ),
    })
    const ads = createAdsController(ON, async () => sdk)
    const form = ads.openPrivacyOptions()
    await flush()
    expect(await ads.start()).toEqual(ALLOWED)
    expect(ads.canShowAds()).toBe(true)
    // The user revokes in the form that was already open.
    finishForm(DENIED)
    expect(await form).toEqual(DENIED)
    expect(ads.canShowAds()).toBe(false)
  })

  it('lets a start() that finishes last win over a privacy form opened after it', async () => {
    let finishGather: (snapshot: ConsentSnapshot) => void = () => undefined
    const sdk = fakeSdk({
      gatherConsent: jest.fn(
        () =>
          new Promise<ConsentSnapshot>((resolve) => (finishGather = resolve)),
      ),
      showPrivacyOptions: jest.fn(async () => DENIED),
    })
    const ads = createAdsController(ON, async () => sdk)
    const started = ads.start()
    await flush()
    expect(await ads.openPrivacyOptions()).toEqual(DENIED)
    // Launch consent completes afterwards, reading the newer shared state.
    finishGather(ALLOWED)
    expect(await started).toEqual(ALLOWED)
    expect(ads.canShowAds()).toBe(true)
    expect(sdk.initialize).toHaveBeenCalledTimes(1)
  })

  it('keeps a slower flow result when a flow called after it fails', async () => {
    let finishGather: (snapshot: ConsentSnapshot) => void = () => undefined
    const sdk = fakeSdk({
      gatherConsent: jest.fn(
        () =>
          new Promise<ConsentSnapshot>((resolve) => (finishGather = resolve)),
      ),
      showPrivacyOptions: jest.fn(async () => {
        throw new Error('form failed')
      }),
    })
    const ads = createAdsController(ON, async () => sdk)
    const started = ads.start()
    await flush()
    // A failed flow reports the last known state and writes nothing.
    expect(await ads.openPrivacyOptions()).toEqual(NO_CONSENT)
    finishGather(ALLOWED)
    expect(await started).toEqual(ALLOWED)
    expect(ads.canShowAds()).toBe(true)
  })

  it('keeps a settled result when a flow that finishes after it fails', async () => {
    let failForm: (error: Error) => void = () => undefined
    const sdk = fakeSdk({
      showPrivacyOptions: jest.fn(
        () =>
          new Promise<ConsentSnapshot>(
            (_resolve, reject) => (failForm = reject),
          ),
      ),
    })
    const ads = createAdsController(ON, async () => sdk)
    const form = ads.openPrivacyOptions()
    await flush()
    expect(await ads.start()).toEqual(ALLOWED)
    failForm(new Error('form failed'))
    expect(await form).toEqual(ALLOWED)
    expect(ads.canShowAds()).toBe(true)
  })

  it('returns the shared consent at return time, not its own native result', async () => {
    let finishInit: () => void = () => undefined
    const sdk = fakeSdk({
      gatherConsent: jest.fn(async () => ALLOWED),
      showPrivacyOptions: jest.fn(async () => DENIED),
      initialize: jest.fn(
        () => new Promise<void>((resolve) => (finishInit = resolve)),
      ),
    })
    const ads = createAdsController(ON, async () => sdk)
    // start() is allowed by its own native call and waits on init.
    const started = ads.start()
    await flush()
    expect(sdk.initialize).toHaveBeenCalledTimes(1)
    // Meanwhile the privacy form revokes consent.
    expect(await ads.openPrivacyOptions()).toEqual(DENIED)
    finishInit()
    expect(await started).toEqual(DENIED)
    expect(ads.canShowAds()).toBe(false)
  })

  it('shares one privacy form between overlapping calls, then opens a new one', async () => {
    let closeForm: (snapshot: ConsentSnapshot) => void = () => undefined
    const sdk = fakeSdk({
      showPrivacyOptions: jest.fn(
        () => new Promise<ConsentSnapshot>((resolve) => (closeForm = resolve)),
      ),
    })
    const ads = createAdsController(ON, async () => sdk)
    const both = [ads.openPrivacyOptions(), ads.openPrivacyOptions()]
    await flush()
    closeForm(DENIED)
    expect(await Promise.all(both)).toEqual([DENIED, DENIED])
    expect(sdk.showPrivacyOptions).toHaveBeenCalledTimes(1)

    void ads.openPrivacyOptions()
    await flush()
    expect(sdk.showPrivacyOptions).toHaveBeenCalledTimes(2)
  })

  it('reads the settled consent without running a flow', async () => {
    const sdk = fakeSdk({ showPrivacyOptions: jest.fn(async () => DENIED) })
    const ads = createAdsController(ON, async () => sdk)
    await ads.start()
    expect(await ads.currentConsent()).toEqual(ALLOWED)
    await ads.openPrivacyOptions()
    expect(await ads.currentConsent()).toEqual(DENIED)
    expect(sdk.gatherConsent).toHaveBeenCalledTimes(1)
  })

  it('reads no permission to request ads while the SDK has failed to start', async () => {
    const initialize = jest.fn(async () => {
      throw new Error('init failed')
    })
    const ads = createAdsController(ON, async () => fakeSdk({ initialize }))
    await ads.start()
    expect(await ads.currentConsent()).toEqual({
      ...ALLOWED,
      canRequestAds: false,
    })
  })

  it('reading consent after a failed launch does not retry it', async () => {
    const gatherConsent = jest.fn(async () => {
      throw new Error('offline')
    })
    const ads = createAdsController(ON, async () => fakeSdk({ gatherConsent }))
    await ads.start()
    expect(await ads.currentConsent()).toEqual(NO_CONSENT)
    expect(gatherConsent).toHaveBeenCalledTimes(1)
  })

  // A deep link to Settings reads before the root layout's effect calls start().
  it.each(['before', 'during'])(
    'a read made %s the launch flow resolves with its answer',
    async (when) => {
      let finishGather: (snapshot: ConsentSnapshot) => void = () => undefined
      const gatherConsent = jest.fn(
        () =>
          new Promise<ConsentSnapshot>((resolve) => (finishGather = resolve)),
      )
      const ads = createAdsController(ON, async () =>
        fakeSdk({ gatherConsent }),
      )
      const early = when === 'before' ? ads.currentConsent() : null
      void ads.start()
      const read = early ?? ads.currentConsent()
      await flush()
      finishGather(ALLOWED)
      expect(await read).toEqual(ALLOWED)
      expect(gatherConsent).toHaveBeenCalledTimes(1)
    },
  )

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

  it('reports an interstitial whose show() rejects as not shown', async () => {
    const sdk = fakeSdk({}, async () => {
      throw new Error('not ready')
    })
    const ads = await started(sdk)
    const result = ads.showInterstitial()
    await flush()
    sdk.ads[0].emit('loaded')
    expect(await result).toBe(false)
  })

  it('reports a show-phase error after load as not shown', async () => {
    const sdk = fakeSdk()
    const ads = await started(sdk)
    const result = ads.showInterstitial()
    await flush()
    sdk.ads[0].emit('loaded')
    sdk.ads[0].emit('error')
    expect(await result).toBe(false)
    expect(sdk.ads[0].destroy).toHaveBeenCalledTimes(1)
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

  it('keeps a loaded rewarded ad alive past the load timeout', async () => {
    jest.useFakeTimers()
    const sdk = fakeSdk()
    const ads = await started(sdk)
    let settled = false
    const result = ads.showRewarded().then((earned) => {
      settled = true
      return earned
    })
    await flush()
    sdk.ads[0].emit('loaded')
    jest.advanceTimersByTime(AD_LOAD_TIMEOUT_MS * 2)
    await flush()
    // Still on screen: the game must not resume, and the reward must still count.
    expect(settled).toBe(false)
    expect(sdk.ads[0].listenerCount()).toBeGreaterThan(0)
    sdk.ads[0].emit('earned')
    sdk.ads[0].emit('closed')
    expect(await result).toBe(true)
    expect(sdk.ads[0].destroy).toHaveBeenCalledTimes(1)
  })

  it('caps a shown ad at a generous maximum', () => {
    expect(AD_MAX_SHOW_MS).toBeGreaterThanOrEqual(60_000)
  })

  it('gives up on an ad that never closes before the reward: no reward, ad destroyed', async () => {
    jest.useFakeTimers()
    const sdk = fakeSdk()
    const ads = await started(sdk)
    let settled = false
    const result = ads.showRewarded().then((earned) => {
      settled = true
      return earned
    })
    await flush()
    sdk.ads[0].emit('loaded')
    jest.advanceTimersByTime(AD_MAX_SHOW_MS - 1)
    await flush()
    expect(settled).toBe(false)

    jest.advanceTimersByTime(1)
    expect(await result).toBe(false)
    expect(sdk.ads[0].destroy).toHaveBeenCalledTimes(1)
    expect(sdk.ads[0].listenerCount()).toBe(0)
  })

  it('keeps an earned reward when the end card outlasts the maximum', async () => {
    jest.useFakeTimers()
    const sdk = fakeSdk()
    const ads = await started(sdk)
    const result = ads.showRewarded()
    await flush()
    sdk.ads[0].emit('loaded')
    sdk.ads[0].emit('earned')
    jest.advanceTimersByTime(AD_MAX_SHOW_MS)
    expect(await result).toBe(true)
    expect(sdk.ads[0].destroy).toHaveBeenCalledTimes(1)
  })

  it('reports a stuck interstitial as not shown', async () => {
    jest.useFakeTimers()
    const sdk = fakeSdk()
    const ads = await started(sdk)
    const result = ads.showInterstitial()
    await flush()
    sdk.ads[0].emit('loaded')
    jest.advanceTimersByTime(AD_MAX_SHOW_MS)
    expect(await result).toBe(false)
  })

  describe('while the player leaves the app', () => {
    const listeners = new Set<(state: AppStateStatus) => void>()
    const stateBefore = AppState.currentState
    const listen = jest.mocked(AppState.addEventListener)
    const listenBefore = listen.getMockImplementation()
    const go = (state: AppStateStatus): void => {
      AppState.currentState = state
      listeners.forEach((listener) => listener(state))
    }

    beforeEach(() => {
      jest.useFakeTimers()
      listen.mockImplementation((_type, listener) => {
        listeners.add(listener)
        return { remove: () => void listeners.delete(listener) }
      })
    })
    afterEach(() => {
      listeners.clear()
      AppState.currentState = stateBefore
      listen.mockImplementation(listenBefore)
    })

    async function showing(): Promise<{
      readonly ad: FakeAd
      readonly outcome: jest.Mock
    }> {
      const sdk = fakeSdk()
      const ads = await started(sdk)
      const outcome = jest.fn()
      void ads.showRewarded().then(outcome)
      await flush()
      sdk.ads[0].emit('loaded')
      return { ad: sdk.ads[0], outcome }
    }

    it('stops the cut-off while away and starts it afresh on return', async () => {
      const { ad, outcome } = await showing()
      jest.advanceTimersByTime(AD_MAX_SHOW_MS - 1)
      go('inactive')
      go('background')
      jest.advanceTimersByTime(AD_MAX_SHOW_MS * 2)
      go('active')
      jest.advanceTimersByTime(AD_MAX_SHOW_MS - 1)
      await flush()
      expect(outcome).not.toHaveBeenCalled()

      // Stuck all the same: it is still abandoned, and nothing keeps listening.
      jest.advanceTimersByTime(1)
      await flush()
      expect(outcome).toHaveBeenCalledWith(false)
      expect(ad.destroy).toHaveBeenCalledTimes(1)
      expect(listeners.size).toBe(0)
    })

    it('stops the cut-off under a call banner, which is only inactive', async () => {
      const { outcome } = await showing()
      go('inactive')
      jest.advanceTimersByTime(AD_MAX_SHOW_MS * 2)
      await flush()
      expect(outcome).not.toHaveBeenCalled()
    })

    it('waits for the return when the ad loads while away', async () => {
      go('background')
      const { outcome } = await showing()
      jest.advanceTimersByTime(AD_MAX_SHOW_MS * 2)
      await flush()
      expect(outcome).not.toHaveBeenCalled()

      go('active')
      jest.advanceTimersByTime(AD_MAX_SHOW_MS)
      await flush()
      expect(outcome).toHaveBeenCalledWith(false)
    })
  })

  it('takes a custom maximum show time', async () => {
    jest.useFakeTimers()
    const sdk = fakeSdk()
    const ads = createAdsController(ON, async () => sdk, AD_LOAD_TIMEOUT_MS, 50)
    await ads.start()
    const result = ads.showInterstitial()
    await flush()
    sdk.ads[0].emit('loaded')
    jest.advanceTimersByTime(50)
    expect(await result).toBe(false)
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
