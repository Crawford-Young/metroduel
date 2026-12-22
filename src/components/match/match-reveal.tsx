import { View } from 'react-native'

import { MatchStage } from '@/components/match/match-stage'
import {
  DamageLine,
  RoundAnswers,
  roundSpoken,
  winLine,
  type RoundSummaryProps,
} from '@/components/match/round-summary'
import { Button } from '@/components/ui/button'
import { AppText } from '@/components/ui/text'
import { useAnnouncement } from '@/hooks/useAnnouncement'
import { useArmed } from '@/hooks/useArmed'
import { REVIVE_HP } from '@/lib/match/loop'

export interface MatchRevealProps extends RoundSummaryProps {
  readonly onNext: () => void
}

/** The round's result: target, both answers, the winner and the damage dealt. */
export function MatchReveal({
  names,
  result,
  onNext,
}: MatchRevealProps): React.JSX.Element {
  // Next round sits in the action area, away from the pad; the arming delay
  // is a backstop so an extra tap can't skip the result.
  const armed = useArmed()
  const headline =
    result.winner === null
      ? 'Tie — no damage'
      : `${winLine(names[result.winner])} the round`
  // The AI's answer lands by itself, so say what it was.
  useAnnouncement(`${headline}. ${roundSpoken({ names, result })}`)
  return (
    <MatchStage
      actions={
        <Button
          label="Next round"
          disabled={!armed}
          dimmed={false}
          onPress={onNext}
        />
      }
    >
      <View className="w-full max-w-sm items-center gap-6">
        <View className="items-center gap-1">
          <AppText
            variant="title"
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            className="text-center"
          >
            {headline}
          </AppText>
          <AppText variant="stat" className="text-center">
            {`Target ${result.target} BPM`}
          </AppText>
        </View>
        <RoundAnswers names={names} result={result} />
        <DamageLine names={names} result={result} />
        {/* A defeat only reaches the reveal through a Second Wind. */}
        {result.defeated ? (
          <AppText variant="body" className="text-center">
            {`Second Wind — back on ${REVIVE_HP} HP`}
          </AppText>
        ) : null}
      </View>
    </MatchStage>
  )
}
