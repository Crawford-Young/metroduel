import expoConfig from 'eslint-config-expo/flat.js'

export default [
  ...expoConfig,
  {
    ignores: [
      'dist/*',
      'dist-play/*',
      'coverage/*',
      '.expo/*',
      'node_modules/*',
      'playwright-report/*',
      'test-results/*',
    ],
  },
  // Old JavaScript on purpose: it has to run on a browser too old for the app.
  { files: ['tools/play/unpack.js'], rules: { 'no-var': 'off' } },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
]
