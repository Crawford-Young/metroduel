import { useEffect, useState } from 'react'
import { View } from 'react-native'

import { ArmedButton } from '@/components/match/armed-button'
import { BEATS, TapPips } from '@/components/match/beat-pips'
import { BpmPicker } from '@/components/match/bpm-picker'
import { MatchStage } from '@/components/match/match-stage'
import { TapPad } from '@/components/match/tap-pad'
import { AppText } from '@/components/ui/text'
import { useAnnouncement } from '@/hooks/useAnnouncement'
import { useAppLeave } from '@/hooks/useAppLeave'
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
const MS_PER_MINUTE = 60_000
const SILENT_NOTE = 'No sound played. Check that Sound is on in Settings.'

export interface HumanTurnProps {
  readonly player: string
  readonly mode: DuelMode
  readonly target: number
  /** Hot-seat: hide the round behind a look-away screen until Ready. */
  readonly handoff: boolean
  readonly onSubmit: (answer: number) => void
  /** The Exit question is open. */
  readonly askingToLeave?: boolean
  readonly useTapTempoImpl?: (opts: UseTapTempoOptions) => TapTempo
  /**
   * The playback hook, passed in by the route (useTempoPlayback). Required so
   * this screen never imports the native audio module itself.
   */
  readonly useTempoPlaybackImpl: () => TempoPlayback
  /** Returns the per-tap vibration; passed in for the same reason. */
  readonly useTapHapticImpl: () => () => void
}

/** One human player's turn: tap the shown tempo, or listen and guess it. */
export function HumanTurn({
  player,
  mode,
  target,
  handoff,
  onSubmit,
  askingToLeave = false,
  useTapTempoImpl = useTapTempo,
  useTempoPlaybackImpl,
  useTapHapticImpl,
}: HumanTurnProps): React.JSX.Element {
  const [revealed, setRevealed] = useState(!handoff)
  const [guess, setGuess] = useState(DEFAULT_GUESS)
  const [playsLeft, setPlaysLeft] = useState(MAX_REPLAYS + 1)
  const [playing, setPlaying] = useState(false)
  /** The last listen made no sound. */
  const [silent, setSilent] = useState(false)
  useAnnouncement(silent ? SILENT_NOTE : null)

  const tapTempo = useTapTempoImpl({
    requiredTaps: BEATS,
    onComplete: onSubmit,
  })
  const playback = useTempoPlaybackImpl()
  const vibrate = useTapHapticImpl()

  // Time spent away or on the Exit question is not tempo: the taps start over.
  // On its close too, as the pad still works under the question.
  const { reset: dropTaps } = tapTempo
  useAppLeave(dropTaps)
  useEffect(() => dropTaps(), [askingToLeave, dropTaps])

  // A timer, not the audio, ends a listen, so Listen always comes back.
  // playsLeft restarts it once the beats really start.
  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(
      () => setPlaying(false),
      (PLAYBACK_BEATS * MS_PER_MINUTE) / target,
    )
    return () => clearTimeout(timer)
  }, [playing, playsLeft, target])

  const listen = async (): Promise<void> => {
    setPlaying(true)
    setSilent(false)
    if (await playback.play(target, PLAYBACK_BEATS)) {
      setPlaysLeft((n) => n - 1)
      return
    }
    // A listen that made no sound isn't spent, but says so.
    setPlaying(false)
    setSilent(true)
  }

  if (!revealed) {
    return (
      // Its own key, so the turn starts fresh, scrolled to the top.
      <MatchStage
        key="handoff"
        actions={
          <ArmedButton label="Ready" onPress={() => setRevealed(true)} />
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
          <TapPad
            taps={tapTempo.tapCount}
            onTap={tapTempo.tap}
            vibrate={vibrate}
          />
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
        <ArmedButton
          variant="outline"
          accessibilityHint={`Plays ${PLAYBACK_BEATS} beats of the tempo to guess`}
          label={
            playsLeft <= MAX_REPLAYS ? `Listen (${playsLeft} left)` : 'Listen'
          }
          disabled={playing || playsLeft <= 0}
          dimmed={playsLeft <= 0}
          onPress={() => void listen()}
        />
        {silent ? (
          <AppText
            variant="muted"
            accessibilityLiveRegion="polite"
            className="text-center"
          >
            {SILENT_NOTE}
          </AppText>
        ) : null}
        <BpmPicker value={guess} onChange={setGuess} />
        <ArmedButton label="Submit" onPress={() => onSubmit(guess)} />
      </View>
    </MatchStage>
  )
}
