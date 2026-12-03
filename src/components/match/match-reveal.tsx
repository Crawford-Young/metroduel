import { Text, View } from 'react-native'

import { MatchStage } from '@/components/match/match-stage'
import {
  DamageLine,
  RoundAnswers,
  type RoundSummaryProps,
} from '@/components/match/round-summary'
import { Button } from '@/components/ui/button'
import { AppText } from '@/components/ui/text'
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
        <AppText variant="label">{`Target ${result.target}`}</AppText>
        <RoundAnswers names={names} result={result} />
        {result.winner === null ? (
          <Text className="text-lg font-semibold text-muted-foreground dark:text-muted-foreground-dark">
            Tie — no damage
          </Text>
        ) : (
          <View className="items-center gap-1">
            <Text className="text-lg font-semibold text-accent dark:text-accent-dark">
              {`${names[result.winner]} wins the round`}
            </Text>
            <DamageLine result={result} />
            {/* A defeat only reaches the reveal through a Second Wind. */}
            {result.defeated ? (
              <AppText variant="body" className="text-center">
                {`Second Wind — back on ${REVIVE_HP} HP`}
              </AppText>
            ) : null}
          </View>
        )}
      </View>
    </MatchStage>
  )
}
