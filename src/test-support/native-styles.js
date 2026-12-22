/* global __dirname, beforeAll, beforeEach */
// JavaScript because it runs on Node's modules, which the app's types leave out.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

import { cssToReactNativeRuntimeOptions } from 'nativewind/dist/metro/common'
import { StyleSheet } from 'react-native'
import { registerCSS, setupAllComponents } from 'react-native-css-interop/test'
import tailwindcss from 'tailwindcss'

import tailwindConfig from '../../tailwind.config'

// Tailwind is a PostCSS plugin, and pnpm keeps its postcss out of our root.
const postcss = createRequire(require.resolve('tailwindcss/package.json'))(
  'postcss',
)

// NativeWind's preset builds for web unless told otherwise.
process.env.NATIVEWIND_OS = 'ios'

const SRC = join(__dirname, '..')

// The first compile loads all of Tailwind: seconds on a slow CI runner.
const COMPILE_TIMEOUT_MS = 60_000

/**
 * Registers hooks that give each test in the current describe the classes used
 * in these source files (paths under src/), compiled the way NativeWind does
 * for iOS, so a test can assert the points a class ends up as.
 *
 * @param {...string} files
 * @returns {void}
 */
export function setUpNativeStyles(...files) {
  let css = ''

  beforeAll(async () => {
    const result = await postcss([
      tailwindcss({
        ...tailwindConfig,
        content: files.map((file) => ({
          raw: readFileSync(join(SRC, file), 'utf8'),
          extension: 'tsx',
        })),
      }),
    ]).process('@tailwind base; @tailwind components; @tailwind utilities;', {
      from: undefined,
    })
    css = result.css
  }, COMPILE_TIMEOUT_MS)

  // Per test, because NativeWind drops its styles in between.
  beforeEach(() => {
    setupAllComponents()
    registerCSS(css, cssToReactNativeRuntimeOptions)
  })
}

/**
 * The resolved style of a host element.
 *
 * @param {{ props: { style?: import('react-native').StyleProp<import('react-native').TextStyle> } }} element
 * @returns {import('react-native').TextStyle}
 */
export function styleOf(element) {
  return StyleSheet.flatten(element.props.style) ?? {}
}
