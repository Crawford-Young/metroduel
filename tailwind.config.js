/**
 * Semantic colour tokens. Each has a light DEFAULT and a `dark` shade; pair
 * them as `bg-background dark:bg-background-dark`. NativeWind's `dark:` follows
 * the system colour scheme (darkMode 'media'); useAppColorScheme gives code the
 * same answer, and makes it dark when the OS states no preference. The
 * primitives in src/components/ui/ hold the pairings so screens rarely spell
 * them out; the JSON is importable for the rare prop that takes a colour value,
 * not a class.
 */
const colors = require('./src/theme/colors.json')

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'media',
  theme: {
    extend: {
      colors,
      fontFamily: {
        // Native takes the first family only (the preset's iOS default is
        // Courier New); Menlo ships with iOS. Web falls through the stack.
        mono: ['Menlo', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
}
