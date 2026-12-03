import { router } from 'expo-router'

import { SettingsScreen } from '@/components/settings/settings-screen'
import { Screen } from '@/components/ui/screen'
import { useMetaStore } from '@/hooks/useMetaStore'
import { appAds } from '@/lib/ads/app-ads'

export default function SettingsRoute(): React.JSX.Element {
  const settings = useMetaStore((state) => state.settings)
  const updateSettings = useMetaStore((state) => state.updateSettings)
  const resetStats = useMetaStore((state) => state.resetStats)
  return (
    <Screen>
      <SettingsScreen
        settings={settings}
        onChangeSettings={updateSettings}
        onResetStats={resetStats}
        ads={appAds}
        onBack={() => router.dismissTo('/')}
      />
    </Screen>
  )
}
