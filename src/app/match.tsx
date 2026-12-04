import { router } from 'expo-router'

import { MatchScreen } from '@/components/match/match-screen'
import { Screen } from '@/components/ui/screen'
import { useMatchPlayback } from '@/hooks/useMatchPlayback'
import { useMetaStore } from '@/hooks/useMetaStore'
import { appAds } from '@/lib/ads/app-ads'

export default function MatchRoute(): React.JSX.Element {
  const stats = useMetaStore((state) => state.stats)
  const recordMatch = useMetaStore((state) => state.recordMatch)
  const setPendingMatch = useMetaStore((state) => state.setPendingMatch)
  return (
    <Screen>
      <MatchScreen
        stats={stats}
        onExit={() => router.dismissTo('/')}
        onRecord={recordMatch}
        onPending={setPendingMatch}
        ads={appAds}
        useTempoPlaybackImpl={useMatchPlayback}
      />
    </Screen>
  )
}
