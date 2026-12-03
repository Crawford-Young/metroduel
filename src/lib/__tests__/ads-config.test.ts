import { adConfigFromEnv, resolveAdConfig } from '@/lib/ads/config'

const FULL = { iosAppId: 'app~1', interstitialId: 'int/1', rewardedId: 'rew/1' }

describe('resolveAdConfig', () => {
  it('is on with every ID set, trimmed', () => {
    expect(resolveAdConfig({ ...FULL, rewardedId: '  rew/1 ' })).toEqual({
      enabled: true,
      ...FULL,
    })
  })

  it.each([
    ['all missing', {}],
    ['app ID blank', { ...FULL, iosAppId: '' }],
    ['interstitial missing', { ...FULL, interstitialId: undefined }],
    ['rewarded whitespace', { ...FULL, rewardedId: '   ' }],
  ])('is off when %s', (_label, env) => {
    expect(resolveAdConfig(env)).toEqual({ enabled: false })
  })
})

describe('adConfigFromEnv', () => {
  const KEYS = [
    'EXPO_PUBLIC_ADMOB_IOS_APP_ID',
    'EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID',
    'EXPO_PUBLIC_ADMOB_REWARDED_ID',
  ] as const
  const saved = KEYS.map((key) => process.env[key])

  afterEach(() => {
    KEYS.forEach((key, i) => {
      if (saved[i] === undefined) delete process.env[key]
      else process.env[key] = saved[i]
    })
  })

  it('is off in the test env, where no IDs are configured', () => {
    KEYS.forEach((key) => delete process.env[key])
    expect(adConfigFromEnv()).toEqual({ enabled: false })
  })

  it('reads the three EXPO_PUBLIC_ADMOB_* variables', () => {
    process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID = FULL.iosAppId
    process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID = FULL.interstitialId
    process.env.EXPO_PUBLIC_ADMOB_REWARDED_ID = FULL.rewardedId
    expect(adConfigFromEnv()).toEqual({ enabled: true, ...FULL })
  })
})
