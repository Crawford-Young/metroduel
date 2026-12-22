import { useState } from 'react'
import { View } from 'react-native'

import { BEATS, TapPips } from '@/components/match/beat-pips'
import { BpmPicker } from '@/components/match/bpm-picker'
import { MatchStage } from '@/components/match/match-stage'
import { TapPad } from '@/components/match/tap-pad'
import { Button } from '@/components/ui/button'
import { AppText } from '@/components/ui/text'
import { useArmed } from '@/hooks/useArmed'
import {
  useTapTempo,
  type TapTempo,
  type UseTapTempoOptions,
} from '@/hooks/useTapTempo'
import type { TempoPlayback } from '@/hooks/useTempoPlayback'
import { DEFAULT_GUESS } from '@/lib/duel/guess'
import type { DuelMode } from '@/lib/duel/types'

// Same rules as the web DuelTurn.
const PLAYBACK_BEATS = 8
const MAX_REPLAYS = 1

export interface HumanTurnProps {
  readonly player: string
  readonly mode: DuelMode
  readonly target: number
  /** Hot-seat: hide the round behind a look-away screen until Ready. */
  readonly handoff: boolean
  readonly onSubmit: (answer: number) => void
  readonly useTapTempoImpl?: (opts: UseTapTempoOptions) => TapTempo
  /**
   * The playback hook, passed in by the route (useTempoPlayback). Required so
   * this screen never imports the native audio module itself.
   */
  readonly useTempoPlaybackImpl: () => TempoPlayback
}

/** One human player's turn: tap the shown tempo, or listen and guess it. */
export function HumanTurn({
  player,
  mode,
  target,
  handoff,
  onSubmit,
  useTapTempoImpl = useTapTempo,
  useTempoPlaybackImpl,
}: HumanTurnProps): React.JSX.Element {
  const [revealed, setRevealed] = useState(!handoff)
  const [guess, setGuess] = useState(DEFAULT_GUESS)
  const [playsLeft, setPlaysLeft] = useState(MAX_REPLAYS + 1)

  const tapTempo = useTapTempoImpl({
    requiredTaps: BEATS,
    onComplete: onSubmit,
  })
  const playback = useTempoPlaybackImpl()
  // Ready sits in the action area, away from the pad P1 just used; the
  // arming delay is a backstop for a tap that still lands there.
  const armed = useArmed()

  if (!revealed) {
    return (
      // Its own key, so the turn starts fresh, scrolled to the top.
      <MatchStage
        key="handoff"
        actions={
          <Button
            label="Ready"
            disabled={!armed}
            dimmed={false}
            onPress={() => setRevealed(true)}
          />
        }
      >
        <View className="w-full max-w-sm items-center gap-6">
          <AppText
            variant="title"
            accessibilityRole="header"
            className="text-center"
          >{`${player}'s turn`}</AppText>
          <AppText variant="muted" className="text-center">
            {`Other player, look away. Press Ready when ${player} is set.`}
          </AppText>
        </View>
      </MatchStage>
    )
  }

  if (mode === 'tap') {
    return (
      <MatchStage>
        <View className="w-full max-w-sm items-center gap-3">
          <AppText
            variant="label"
            accessibilityRole="header"
            className="text-center"
          >
            Tap this tempo
          </AppText>
          <View
            accessible
            accessibilityLabel={`${target} BPM`}
            className="max-w-full flex-row flex-wrap items-baseline justify-center gap-x-2"
          >
            <AppText variant="display">{target}</AppText>
            <AppText variant="label">BPM</AppText>
          </View>
          <TapPips taps={tapTempo.tapCount} />
          <TapPad taps={tapTempo.tapCount} onTap={tapTempo.tap} />
        </View>
      </MatchStage>
    )
  }

  return (
    <MatchStage>
      <View className="w-full max-w-sm items-center gap-6">
        <AppText
          variant="label"
          accessibilityRole="header"
          className="text-center"
        >
          Guess the tempo
        </AppText>
        <Button
          variant="outline"
          accessibilityHint={`Plays ${PLAYBACK_BEATS} beats of the tempo to guess`}
          label={
            playsLeft <= MAX_REPLAYS ? `Listen (${playsLeft} left)` : 'Listen'
          }
          disabled={playsLeft <= 0}
          onPress={() => {
            playback.play(target, PLAYBACK_BEATS)
            setPlaysLeft((n) => n - 1)
          }}
        />
        <BpmPicker value={guess} onChange={setGuess} />
        <Button label="Submit" onPress={() => onSubmit(guess)} />
      </View>
    </MatchStage>
  )
}
