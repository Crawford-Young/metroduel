// react-native-nitro-modules looks up its native TurboModule at import time,
// which Jest has no way to provide. react-native-mmkv only touches it on
// device: under Jest it returns its own in-memory mock (createMockMMKV), so
// stubbing the bridge is enough. Anything that reaches it here fails loudly.
jest.mock('react-native-nitro-modules', () => ({
  NitroModules: {
    createHybridObject: (name: string): never => {
      throw new Error(
        `NitroModules.createHybridObject(${name}) called under Jest`,
      )
    },
  },
}))

// react-native-worklets (under Reanimated) reaches for its native module at
// import time; this is the mock it ships for Jest.
jest.mock('react-native-worklets', () =>
  jest.requireActual('react-native-worklets/src/mock'),
)
