import { Text, View } from 'react-native'

import { BorderTag } from '@/components/match/border-tag'
import { AppText, TABULAR_NUMS } from '@/components/ui/text'
import { useLargeText } from '@/hooks/useLargeText'
import type { PlayerIndex, RoundResult } from '@/lib/duel/types'

/** Player 1's name in solo play; the copy then speaks to them. */
export const YOU = 'You'

const MONO = 'font-mono text-base'
const MONO_BOLD = 'font-mono text-xl font-bold'
const FOREGROUND = 'text-foreground dark:text-foreground-dark'
// The damage line's 21 pt stops growing where "Maestro" still fits a small phone.
const DAMAGE_MAX_SCALE = 3
const ACCENT = 'text-accent dark:text-accent-dark'

export interface RoundSummaryProps {
  readonly names: readonly [string, string]
  readonly result: RoundResult
}

/** "P1 wins", or "You win". */
export function winLine(name: string): string {
  return `${name} ${name === YOU ? 'win' : 'wins'}`
}

/** Who lost the round; null for a tie. */
function loserOf({ names, result }: RoundSummaryProps): string | null {
  return result.winner === null ? null : names[result.winner === 0 ? 1 : 0]
}

function lossSpoken(loser: string, damage: number): string {
  return `${loser} ${loser === YOU ? 'lose' : 'loses'} ${damage} HP`
}

interface Answer {
  readonly name: string
  readonly bpm: number
  /** How far off the target, below it negative. */
  readonly delta: number
  readonly closest: boolean
}

function answers({
  names,
  result,
}: RoundSummaryProps): readonly [Answer, Answer] {
  const answer = (index: PlayerIndex, bpm: number): Answer => ({
    name: names[index],
    bpm,
    delta: bpm - result.target,
    closest: result.winner === index,
  })
  return [answer(0, result.p1Answer), answer(1, result.p2Answer)]
}

function deltaSpoken(delta: number): string {
  if (delta === 0) return 'exact'
  return `${Math.abs(delta)} too ${delta > 0 ? 'fast' : 'slow'}`
}

function deltaDrawn(delta: number): string {
  if (delta === 0) return '0'
  return delta > 0 ? `+${delta}` : `−${-delta}`
}

function answerSpoken({ name, bpm, delta, closest }: Answer): string {
  return `${name}, ${bpm} BPM, ${deltaSpoken(delta)}${closest ? ', closest' : ''}`
}

/** The whole round as one announcement: target, both answers, the damage. */
export function roundSpoken(summary: RoundSummaryProps): string {
  const { target, damage } = summary.result
  const loser = loserOf(summary)
  return [
    `Target ${target} BPM`,
    ...answers(summary).map(answerSpoken),
    ...(loser === null ? [] : [lossSpoken(loser, damage)]),
  ]
    .map((sentence) => `${sentence}.`)
    .join(' ')
}

/** Each player's answer and how far off it was; the closest one is ringed. */
export function RoundAnswers(summary: RoundSummaryProps): React.JSX.Element {
  // At large text each row would wrap in its own place, so all of them stack.
  const large = useLargeText()
  const layout = large
    ? 'items-start'
    : 'flex-row flex-wrap items-center gap-x-3'
  return (
    <View className="w-full gap-3">
      {answers(summary).map((answer) => {
        const { name, bpm, delta, closest } = answer
        const ink = closest ? ACCENT : FOREGROUND
        return (
          <View
            key={name}
            accessible
            accessibilityLabel={answerSpoken(answer)}
            className={`w-full ${layout} rounded-xl border-2 px-4 py-2 ${
              closest
                ? 'border-accent dark:border-accent-dark'
                : 'border-border dark:border-border-dark'
            }`}
          >
            {closest ? <BorderTag label="Closest" /> : null}
            <AppText variant="heading" className="max-w-full grow">
              {name}
            </AppText>
            <Text className={`${MONO} ${FOREGROUND}`} style={TABULAR_NUMS}>
              {`${bpm} BPM`}
            </Text>
            <Text
              className={`${large ? '' : 'min-w-12 text-right'} ${MONO_BOLD} ${ink}`}
              style={TABULAR_NUMS}
            >
              {deltaDrawn(delta)}
            </Text>
          </View>
        )
      })}
    </View>
  )
}

/**
 * What the round cost its loser, and how: the gap times the winner's
 * multiplier. Nothing for a tie.
 */
export function DamageLine(
  summary: RoundSummaryProps,
): React.JSX.Element | null {
  const { gap, multiplier, damage } = summary.result
  const loser = loserOf(summary)
  if (loser === null) return null
  return (
    <View className="items-center gap-1">
      <Text
        accessibilityLabel={lossSpoken(loser, damage)}
        maxFontSizeMultiplier={DAMAGE_MAX_SCALE}
        className="text-center text-2xl font-bold text-danger dark:text-danger-dark"
        style={TABULAR_NUMS}
      >
        {`${loser} −${damage} HP`}
      </Text>
      <Text
        className="text-center font-mono text-sm text-muted-foreground dark:text-muted-foreground-dark"
        style={TABULAR_NUMS}
      >
        {`${gap} gap × ${multiplier} = ${damage} damage`}
      </Text>
    </View>
  )
}
