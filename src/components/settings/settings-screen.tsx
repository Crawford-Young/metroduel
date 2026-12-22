import { useEffect, useState } from 'react'
import { ScrollView, Switch, View } from 'react-native'

import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { AppText } from '@/components/ui/text'
import { useAppColorScheme } from '@/hooks/useAppColorScheme'
import type { MetaSettings } from '@/hooks/useMetaStore'
import type { ConsentSnapshot } from '@/lib/ads/sdk'
import colors from '@/theme/colors.json'

/** The slice of the app's ads (appAds) this screen uses; a fake in tests. */
export interface SettingsAds {
  /** Resolves the current consent snapshot (shares the launch call if still running). */
  readonly start: () => Promise<ConsentSnapshot>
  /** Shows the UMP privacy options form; resolves the snapshot after it. */
  readonly openPrivacyOptions: () => Promise<ConsentSnapshot>
}

export interface SettingsScreenProps {
  readonly settings: MetaSettings
  readonly onChangeSettings: (patch: Partial<MetaSettings>) => void
  readonly onResetStats: () => void
  readonly ads: SettingsAds
  readonly onBack: () => void
}

const SECTION = 'w-full gap-3'
// iOS draws a white thumb in both states and themes. react-native-web paints the
// on-state thumb teal unless given this web-only prop. Spread, never written as
// an attribute: RN's Switch types don't know it.
const WEB_THUMB = { activeThumbColor: colors.foreground.dark }
const CARD =
  'rounded-2xl border border-border px-4 py-3 dark:border-border-dark'

/** Sound and haptics, the privacy options row when consent needs it, and reset. */
export function SettingsScreen({
  settings,
  onChangeSettings,
  onResetStats,
  ads,
  onBack,
}: SettingsScreenProps): React.JSX.Element {
  const [privacyRow, setPrivacyRow] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [cleared, setCleared] = useState(false)

  // Settings has no snapshot getter to read, so ask again; the call shares the
  // launch-time flow if that is still running.
  useEffect(() => {
    void ads.start().then((snapshot) => {
      setPrivacyRow(snapshot.privacyOptionsRequired)
    })
  }, [ads])

  const openPrivacyOptions = async (): Promise<void> => {
    const snapshot = await ads.openPrivacyOptions()
    setPrivacyRow(snapshot.privacyOptionsRequired)
  }

  return (
    <View className="flex-1">
      <PageHeader title="Settings" onBack={onBack} />
      <ScrollView contentContainerClassName="w-full max-w-sm gap-8 self-center px-6 py-6">
        <View className={SECTION}>
          <AppText variant="label" accessibilityRole="header">
            Feedback
          </AppText>
          <ToggleRow
            label="Sound"
            testID="settings-sound"
            hint="Metronome clicks. Guess mode needs sound to hear the tempo."
            value={settings.sound}
            onChange={(sound) => onChangeSettings({ sound })}
          />
          <ToggleRow
            label="Haptics"
            testID="settings-haptics"
            hint="Vibration feedback."
            value={settings.haptics}
            onChange={(haptics) => onChangeSettings({ haptics })}
          />
        </View>

        {privacyRow ? (
          <View className={SECTION}>
            <AppText variant="label" accessibilityRole="header">
              Privacy
            </AppText>
            <Button
              label="Privacy options"
              variant="outline"
              className="w-full px-6 py-4"
              accessibilityHint="Review or change your ad consent choices"
              onPress={() => void openPrivacyOptions()}
            />
          </View>
        ) : null}

        <View className={SECTION}>
          <AppText variant="label" accessibilityRole="header">
            Data
          </AppText>
          {confirming ? (
            <View
              className={`gap-4 border-danger dark:border-danger-dark ${CARD}`}
            >
              <AppText variant="heading">Reset all stats?</AppText>
              <AppText variant="muted">
                This clears your matches, streaks and win–loss records, and
                re-locks the AI ladder: only Rookie stays open. It can’t be
                undone.
              </AppText>
              <View className="flex-row gap-3">
                <Button
                  label="Cancel"
                  variant="outline"
                  className="flex-1 px-4 py-3"
                  onPress={() => setConfirming(false)}
                />
                <Button
                  label="Reset stats"
                  variant="danger"
                  className="flex-1 px-4 py-3"
                  onPress={() => {
                    onResetStats()
                    setConfirming(false)
                    setCleared(true)
                  }}
                />
              </View>
            </View>
          ) : (
            <Button
              label="Reset stats"
              variant="outline"
              className="w-full px-6 py-4"
              onPress={() => {
                setCleared(false)
                setConfirming(true)
              }}
            />
          )}
          {cleared ? (
            <AppText variant="muted" accessibilityLiveRegion="polite">
              Stats cleared.
            </AppText>
          ) : null}
        </View>
      </ScrollView>
    </View>
  )
}

function ToggleRow({
  label,
  testID,
  hint,
  value,
  onChange,
}: {
  readonly label: string
  /** For Maestro: the heading and the switch share the label text. */
  readonly testID: string
  readonly hint: string
  readonly value: boolean
  readonly onChange: (value: boolean) => void
}): React.JSX.Element {
  // Switch takes colour values, not classes.
  const light = useAppColorScheme() === 'light'
  const track = light ? colors.border.DEFAULT : colors.border.dark
  const on = light ? colors.accent.DEFAULT : colors.accent.dark
  return (
    <View className={`flex-row items-center gap-4 ${CARD}`}>
      <View className="flex-1 gap-1">
        <AppText variant="heading">{label}</AppText>
        <AppText variant="muted">{hint}</AppText>
      </View>
      <Switch
        testID={testID}
        accessibilityLabel={label}
        accessibilityHint={hint}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: track, true: on }}
        ios_backgroundColor={track}
        {...WEB_THUMB}
      />
    </View>
  )
}
