import { test as base } from '@playwright/test'

export { expect } from '@playwright/test'

interface Fixtures {
  /** On for every test: fails it if the app logged an error or threw. */
  readonly noAppErrors: void
}

export const test = base.extend<Fixtures>({
  noAppErrors: [
    async ({ context }, runTest) => {
      const errors: string[] = []
      context.on('console', (message) => {
        if (message.type() === 'error')
          errors.push(`console: ${message.text()}`)
      })
      context.on('weberror', (webError) => {
        const error = webError.error()
        errors.push(`uncaught: ${error.stack || String(error)}`)
      })
      await runTest()
      base.expect(errors, 'errors from the app').toEqual([])
    },
    { auto: true },
  ],
})
