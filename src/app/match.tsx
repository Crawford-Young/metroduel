import { router } from 'expo-router'

import { MatchScreen } from '@/components/match/match-screen'
import { Screen } from '@/components/ui/screen'
import { useMetaStore } from '@/hooks/useMetaStore'
import { useTempoPlayback } from '@/hooks/useTempoPlayback'

export default function MatchRoute(): React.JSX.Element {
  const stats = useMetaStore((state) => state.stats)
  return (
    <Screen>
      <MatchScreen
        stats={stats}
        onExit={() => router.dismissTo('/')}
        useTempoPlaybackImpl={useTempoPlayback}
      />
    </Screen>
  )
}
