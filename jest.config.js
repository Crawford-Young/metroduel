/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  // jest-expo's list plus decode-uri-component, which is ESM-only at the 0.5.1 override
  // (pnpm-workspace.yaml) and is reached through expo-router > query-string.
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|@sentry/react-native|native-base|standard-navigation|decode-uri-component))',
    '/node_modules/react-native-reanimated/plugin/',
    '/node_modules/@react-native/babel-preset/',
  ],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@/assets/(.*)$': '<rootDir>/assets/$1',
  },
  collectCoverageFrom: [
    'src/lib/**/*.{ts,tsx}',
    'src/hooks/**/*.{ts,tsx}',
    // Expo template theming hooks — presentation infra, not game logic.
    // Removed when the UI is rebuilt; drop these exclusions then.
    '!src/hooks/use-color-scheme*.ts',
    '!src/hooks/use-theme.ts',
  ],
  coverageThreshold: {
    global: {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
  },
}
