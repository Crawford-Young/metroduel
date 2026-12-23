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
  // The first render in a file loads and transforms React Native inside that test's own time:
  // ~0.3 s with a warm transform cache, ~6 s with a cold one, more on a CI runner.
  testTimeout: 30_000,
  // e2e/ holds Playwright specs (`pnpm e2e`), which Jest's own test pattern matches too.
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/e2e/'],
  setupFiles: ['<rootDir>/jest.setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  collectCoverageFrom: ['src/lib/**/*.{ts,tsx}', 'src/hooks/**/*.{ts,tsx}'],
  coverageThreshold: {
    global: {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
  },
}
