import { router } from 'expo-router'

import { StatsScreen } from '@/components/stats/stats-screen'
import { Screen } from '@/components/ui/screen'
import { useMetaStore } from '@/hooks/useMetaStore'

export default function StatsRoute(): React.JSX.Element {
  const stats = useMetaStore((state) => state.stats)
  return (
    <Screen>
      <StatsScreen stats={stats} onBack={() => router.dismissTo('/')} />
    </Screen>
  )
}
