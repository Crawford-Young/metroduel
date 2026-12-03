const preset = require('jest-expo/jest-preset')

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  // jest-expo's list, with decode-uri-component added to its allow-list: the 0.5.1 override
  // (pnpm-workspace.yaml) is ESM-only and is reached through expo-router > query-string.
  transformIgnorePatterns: preset.transformIgnorePatterns.map((pattern) =>
    pattern.startsWith('/node_modules/(?!(.pnpm|')
      ? pattern.replace(/\)\)$/, '|decode-uri-component))')
      : pattern,
  ),
  setupFiles: ['<rootDir>/jest.setup.ts'],
  moduleNameMapper: {
    // Most specific first: Jest uses the first pattern that matches.
    '^@/assets/(.*)$': '<rootDir>/assets/$1',
    '^@/(.*)$': '<rootDir>/src/$1',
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
