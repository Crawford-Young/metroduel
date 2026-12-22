import appConfig from '../../app.config'
import easJson from '../../eas.json'

const SAMPLE_ID = 'ca-app-pub-3940256099942544~1458507581'
const REAL_ID = 'ca-app-pub-1234567890123456~1234567890'
const KEYS = [
  'EXPO_PUBLIC_ADMOB_IOS_APP_ID',
  'RELEASE_BUILD',
  'EAS_BUILD_RUNNER',
] as const

function iosAppId(): string {
  const { plugins } = appConfig({ config: { plugins: ['expo-router'] } })
  return plugins[1][1].iosAppId
}

describe('app.config.js', () => {
  const saved = { ...process.env }

  beforeEach(() => KEYS.forEach((key) => delete process.env[key]))
  afterAll(() => {
    process.env = saved
  })

  it('gives a build with no AdMob app ID the Google sample one', () => {
    expect(iosAppId()).toBe(SAMPLE_ID)
  })

  // Off by default in the plugin: the ads SDK then sends usage data at launch.
  it('holds the ads SDK’s usage data back until consent starts the SDK', () => {
    const { plugins } = appConfig({ config: {} })
    expect(plugins[0][1].delayAppMeasurementInit).toBe(true)
  })

  it('uses the AdMob app ID that is set, trimmed', () => {
    process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID = ` ${REAL_ID} `
    expect(iosAppId()).toBe(REAL_ID)
  })

  describe('on an EAS builder with the production profile', () => {
    beforeEach(() => {
      Object.assign(process.env, easJson.build.production.env)
      process.env.EAS_BUILD_RUNNER = 'eas-build'
    })

    it.each([
      ['unset', undefined],
      ['blank', '  '],
      ['the Google sample', SAMPLE_ID],
      [
        'another ID from the Google sample account',
        'ca-app-pub-3940256099942544~3347511713',
      ],
      ['an ad unit ID', 'ca-app-pub-1234567890123456/1234567890'],
    ])('fails when the AdMob app ID is %s', (_label, id) => {
      if (id !== undefined) process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID = id
      expect(iosAppId).toThrow('EXPO_PUBLIC_ADMOB_IOS_APP_ID')
    })

    it('builds with a real AdMob app ID', () => {
      process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID = REAL_ID
      expect(iosAppId()).toBe(REAL_ID)
    })
  })

  // eas-cli reads the config once before it has fetched the EAS environment, to find the project.
  it('does not fail on the machine that starts a production build', () => {
    Object.assign(process.env, easJson.build.production.env)
    expect(iosAppId()).toBe(SAMPLE_ID)
  })

  it.each(['development', 'preview'] as const)(
    'lets a %s build use the sample ID',
    (profile) => {
      Object.assign(process.env, { env: {}, ...easJson.build[profile] }.env)
      process.env.EAS_BUILD_RUNNER = 'eas-build'
      expect(iosAppId()).toBe(SAMPLE_ID)
    },
  )
})
