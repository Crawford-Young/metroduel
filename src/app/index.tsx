import { Link } from 'expo-router'
import { ScrollView, View } from 'react-native'

import { Button } from '@/components/ui/button'
import { Screen } from '@/components/ui/screen'
import { AppText } from '@/components/ui/text'

// Side padding small enough that "Settings" fits a small phone at the largest text size.
const MENU_BUTTON = 'px-4 py-4'

// One bar of four, the tall accented tick being the downbeat. Whole-point sizes
// in px, so the edges land on device pixels.
const TICK = 'w-[3px] rounded-full'
const BEAT = `h-[24px] bg-muted-foreground dark:bg-muted-foreground-dark ${TICK}`
const TICKS = [
  `h-[44px] bg-accent dark:bg-accent-dark ${TICK}`,
  BEAT,
  BEAT,
  BEAT,
] as const

/** The menu: Play, plus the player's record and the settings. */
export default function HomeScreen(): React.JSX.Element {
  return (
    <Screen>
      <ScrollView
        testID="home-scroll"
        contentContainerClassName="grow items-center justify-center gap-10 px-6 py-8"
      >
        <View className="items-center gap-6">
          <Emblem />
          <View className="items-center gap-2">
            <AppText
              variant="title"
              accessibilityRole="header"
              numberOfLines={1}
              adjustsFontSizeToFit
              className="max-w-full"
            >
              MetroDuel
            </AppText>
            <AppText variant="label" className="max-w-full text-center">
              Tempo battles
            </AppText>
          </View>
        </View>
        {/* As wide as the widest label once large text outgrows 14rem. */}
        <View className="min-w-56 max-w-full gap-4">
          <Link href="/match" asChild>
            <Button label="Play" testID="menu-play" className={MENU_BUTTON} />
          </Link>
          <Link href="/stats" asChild>
            <Button
              label="Stats"
              testID="menu-stats"
              variant="outline"
              className={MENU_BUTTON}
            />
          </Link>
          <Link href="/settings" asChild>
            <Button
              label="Settings"
              testID="menu-settings"
              variant="outline"
              className={MENU_BUTTON}
            />
          </Link>
        </View>
      </ScrollView>
    </Screen>
  )
}

/** Four metronome ticks above the title; decoration, so VoiceOver skips it. */
function Emblem(): React.JSX.Element {
  return (
    <View
      testID="home-emblem"
      aria-hidden
      className="flex-row items-end gap-[9px]"
    >
      {TICKS.map((tick, i) => (
        <View key={i} className={tick} />
      ))}
    </View>
  )
}
