import { View } from 'react-native'

import { ArmedButton } from '@/components/match/armed-button'
import { MatchStage } from '@/components/match/match-stage'
import {
  DamageLine,
  RoundAnswers,
  roundSpoken,
  winLine,
  type RoundSummaryProps,
} from '@/components/match/round-summary'
import { AppText } from '@/components/ui/text'
import { useAnnouncement } from '@/hooks/useAnnouncement'
import { REVIVE_HP } from '@/lib/match/loop'

const SECOND_WIND_LINE = `Second Wind — back on ${REVIVE_HP} HP`

export interface MatchRevealProps extends RoundSummaryProps {
  readonly onNext: () => void
}

/** The round's result: target, both answers, the winner and the damage dealt. */
export function MatchReveal({
  names,
  result,
  onNext,
}: MatchRevealProps): React.JSX.Element {
  const headline =
    result.winner === null
      ? 'Tie — no damage'
      : `${winLine(names[result.winner])} the round`
  // A defeat only reaches the reveal through a Second Wind.
  const revived = result.defeated
  // The AI's answer lands by itself, so say what it was.
  useAnnouncement(
    `${headline}. ${roundSpoken({ names, result })}${
      revived ? ` ${SECOND_WIND_LINE}.` : ''
    }`,
  )
  return (
    <MatchStage actions={<ArmedButton label="Next round" onPress={onNext} />}>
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
        {revived ? (
          <AppText variant="body" className="text-center">
            {SECOND_WIND_LINE}
          </AppText>
        ) : null}
      </View>
    </MatchStage>
  )
}
