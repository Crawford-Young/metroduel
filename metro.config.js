const { getDefaultConfig } = require('expo/metro-config')
const { withNativeWind } = require('nativewind/metro')

const config = getDefaultConfig(__dirname)

// Metro's cache doesn't notice a changed EXPO_PUBLIC_ value, so the click-choice build
// (`pnpm build:clicks`) gets a cache of its own, which no other build reads.
if (process.env.EXPO_PUBLIC_CLICK_CHOICES === '1') {
  config.cacheVersion = `${config.cacheVersion}-click-choices`
}

module.exports = withNativeWind(config, { input: './src/global.css' })
