import { defineConfig } from '@playwright/test'

const PORT = 4173
const URL = `http://localhost:${PORT}`

const ONE_FILE = 'one-file.spec.ts'

// Plays the exported web build in dist/ (`pnpm build:web`), never the dev server.
// The one-file project opens dist-play/ from disk (`pnpm build:play`).
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // No retries: a test that only passes the second time is a bug to look at.
  retries: 0,
  // A match is a handful of rounds, and the AI really thinks for 1.4 to 2.6 s in each.
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: URL,
    browserName: 'chromium',
    viewport: { width: 390, height: 844 },
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'web', testIgnore: ONE_FILE },
    { name: 'one-file', testMatch: ONE_FILE },
  ],
  webServer: {
    command: `pnpm exec expo serve --port ${PORT}`,
    url: URL,
  },
})
