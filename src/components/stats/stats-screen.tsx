import { ScrollView, Text, View } from 'react-native'

import { PageHeader } from '@/components/ui/page-header'
import { AppText, TABULAR_NUMS } from '@/components/ui/text'
import { useLargeText } from '@/hooks/useLargeText'
import { AI_TIERS, type AiTier } from '@/lib/duel/ai'
import { AI_TIER_LABELS } from '@/lib/duel/opponent'
import type { DuelMode } from '@/lib/duel/types'
import {
  isTierUnlocked,
  type MatchRecord,
  type MetaStats,
  type TierStats,
} from '@/lib/meta/stats'

const MODE_LABELS: Readonly<Record<DuelMode, string>> = {
  tap: 'Tap',
  guess: 'Guess',
}

const NBSP = '\u00a0'
/** Between drawn facts, never starting a line; spoken labels use commas. */
const DOT = `${NBSP}· `

const CARD =
  'rounded-2xl border border-border px-4 py-3 dark:border-border-dark'
// Name left, value right; the value drops to its own line when they don't fit.
const LADDER_ROW = `flex-row flex-wrap items-center justify-between gap-2 ${CARD}`

const count = (n: number, one: string, many: string): string =>
  `${n} ${n === 1 ? one : many}`

const spokenRecord = ({ wins, losses }: TierStats): string =>
  `${count(wins, 'win', 'wins')}, ${count(losses, 'loss', 'losses')}`

export interface StatsScreenProps {
  readonly stats: MetaStats
  readonly onBack: () => void
}

/** Lifetime record: totals, streaks, the AI ladder and the latest matches. */
export function StatsScreen({
  stats,
  onBack,
}: StatsScreenProps): React.JSX.Element {
  const fresh = stats.matchesPlayed === 0 && stats.recent.length === 0
  return (
    <ScrollView testID="stats-scroll" className="flex-1">
      <PageHeader title="Stats" onBack={onBack} />
      <View className="w-full max-w-[480px] gap-8 self-center px-6 py-6">
        {fresh ? (
          <View className={`items-center gap-2 py-6 ${CARD}`}>
            <AppText
              variant="heading"
              accessibilityRole="header"
              className="text-center"
            >
              No matches yet
            </AppText>
            <AppText variant="muted" className="text-center">
              Finish a match to start your record.
            </AppText>
          </View>
        ) : (
          <View className="flex-row flex-wrap gap-3">
            <Total label="Matches played" value={stats.matchesPlayed} />
            <Total label="Hot-seat matches" value={stats.hotSeatMatches} />
            <Total label="Solo streak" value={stats.soloStreak} />
            <Total label="Best solo streak" value={stats.bestSoloStreak} />
          </View>
        )}

        <Section
          title="AI ladder"
          aside={fresh ? null : <LadderTotal stats={stats} />}
        >
          {AI_TIERS.map((tier, i) => (
            <TierRow
              key={tier}
              tier={tier}
              stats={stats}
              below={i > 0 ? AI_TIERS[i - 1] : null}
            />
          ))}
        </Section>

        {fresh ? null : (
          <Section title="Recent matches">
            {stats.recent.map((match, i) => (
              <RecentMatch key={`${match.endedAt}-${i}`} match={match} />
            ))}
          </Section>
        )}
      </View>
    </ScrollView>
  )
}

interface SectionProps {
  readonly title: string
  /** Sits at the right end of the title's line. */
  readonly aside?: React.ReactNode
  readonly children: React.ReactNode
}

function Section({
  title,
  aside = null,
  children,
}: SectionProps): React.JSX.Element {
  return (
    <View className="gap-3">
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <AppText variant="label" accessibilityRole="header">
          {title}
        </AppText>
        {aside}
      </View>
      {children}
    </View>
  )
}

interface TotalProps {
  readonly label: string
  readonly value: number
}

function Total({ label, value }: TotalProps): React.JSX.Element {
  const basis = useLargeText() ? 'basis-full' : 'basis-[40%]'
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      className={`grow gap-1 ${basis} ${CARD}`}
    >
      <AppText variant="stat">{value}</AppText>
      <AppText variant="muted">{label}</AppText>
    </View>
  )
}

interface LadderTotalProps {
  readonly stats: MetaStats
}

/** Wins and losses over every AI tier. */
function LadderTotal({ stats }: LadderTotalProps): React.JSX.Element {
  const total = AI_TIERS.reduce<TierStats>(
    (sum, tier) => ({
      wins: sum.wins + stats.tiers[tier].wins,
      losses: sum.losses + stats.tiers[tier].losses,
    }),
    { wins: 0, losses: 0 },
  )
  return (
    // The right padding lines it up with the records in the cards below.
    <View
      accessible
      accessibilityLabel={`All tiers: ${spokenRecord(total)}`}
      className="max-w-full pr-4"
    >
      <WinLoss {...total} />
    </View>
  )
}

/** "3 W · 1 L", with the wins in the accent colour once there are any. */
function WinLoss({ wins, losses }: TierStats): React.JSX.Element {
  const tone =
    wins > 0
      ? 'text-accent dark:text-accent-dark'
      : 'text-foreground dark:text-foreground-dark'
  return (
    <AppText style={TABULAR_NUMS}>
      <Text className={`font-semibold ${tone}`}>{`${wins}${NBSP}W`}</Text>
      {`${DOT}${losses}${NBSP}L`}
    </AppText>
  )
}

interface TierRowProps {
  readonly tier: AiTier
  readonly stats: MetaStats
  readonly below: AiTier | null
}

function TierRow({ tier, stats, below }: TierRowProps): React.JSX.Element {
  const label = AI_TIER_LABELS[tier]
  // Rookie is always open, so a locked tier always has one below it.
  if (below !== null && !isTierUnlocked(stats, tier)) {
    const unlockHint = `Beat ${AI_TIER_LABELS[below]} to unlock`
    return (
      <View
        accessible
        accessibilityLabel={`${label}, locked. ${unlockHint}`}
        accessibilityState={{ disabled: true }}
        className={`border-dashed ${LADDER_ROW}`}
      >
        {/* Dimmed by colour, not opacity: the unlock hint must stay readable. */}
        <Text className="text-base font-semibold text-muted-foreground dark:text-muted-foreground-dark">
          {label}
        </Text>
        <AppText variant="muted">{unlockHint}</AppText>
      </View>
    )
  }
  const record = stats.tiers[tier]
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${spokenRecord(record)}`}
      className={LADDER_ROW}
    >
      <AppText variant="heading">{label}</AppText>
      <WinLoss {...record} />
    </View>
  )
}

interface RecentMatchProps {
  readonly match: MatchRecord
}

/** Solo reads from player 1's side (the phone's owner); hot-seat names the winner. */
function RecentMatch({ match }: RecentMatchProps): React.JSX.Element {
  // A fact stays on one line until large text could make it wider than the card.
  const space = useLargeText() ? ' ' : NBSP
  const rounds = count(match.rounds, 'round', 'rounds')
  const mode = MODE_LABELS[match.mode]
  const hotSeat = match.opponent === 'hotseat'
  const won = match.winner === 0
  const headline = hotSeat
    ? ['Hot-seat', `P${match.winner + 1} won`]
    : [`${won ? 'Win' : 'Loss'} vs ${AI_TIER_LABELS[match.opponent]} AI`]
  const damage = hotSeat
    ? [`P1 dealt ${match.damageDealt}`, `P2 dealt ${match.damageTaken}`]
    : [`dealt ${match.damageDealt}`, `took ${match.damageTaken}`]
  const detail = [mode, rounds, ...damage]
  const tone =
    hotSeat || won
      ? 'text-foreground dark:text-foreground-dark'
      : 'text-muted-foreground dark:text-muted-foreground-dark'
  return (
    <View
      testID="recent-match"
      accessible
      accessibilityLabel={`${headline.join(', ')}. ${detail.join(', ')}`}
      className={`gap-1 ${CARD}`}
    >
      <Text className={`text-base font-semibold ${tone}`}>
        {headline.join(DOT)}
      </Text>
      <AppText variant="muted" style={TABULAR_NUMS}>
        {detail.map((fact) => fact.replaceAll(' ', space)).join(DOT)}
      </AppText>
    </View>
  )
}
