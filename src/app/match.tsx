import { router, Stack } from 'expo-router'
import { useState } from 'react'

import { MatchScreen } from '@/components/match/match-screen'
import { Screen } from '@/components/ui/screen'
import { useMatchPlayback } from '@/hooks/useMatchPlayback'
import { useMetaStore } from '@/hooks/useMetaStore'
import { useTapHaptic } from '@/hooks/useTapHaptic'
import { appAds } from '@/lib/ads/app-ads'

export default function MatchRoute(): React.JSX.Element {
  const stats = useMetaStore((state) => state.stats)
  const recordMatch = useMetaStore((state) => state.recordMatch)
  const setPendingMatch = useMetaStore((state) => state.setPendingMatch)
  const [playing, setPlaying] = useState(false)
  return (
    <Screen>
      {/* A back swipe would leave a match without Exit's question. */}
      <Stack.Screen options={{ gestureEnabled: !playing }} />
      <MatchScreen
        stats={stats}
        onStart={() => setPlaying(true)}
        onExit={() => router.dismissTo('/')}
        onRecord={recordMatch}
        onPending={setPendingMatch}
        ads={appAds}
        useTempoPlaybackImpl={useMatchPlayback}
        useTapHapticImpl={useTapHaptic}
      />
    </Screen>
  )
}
