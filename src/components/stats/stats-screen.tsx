import { ScrollView, Text, View } from 'react-native'

import { PageHeader } from '@/components/ui/page-header'
import { AppText } from '@/components/ui/text'
import { AI_TIERS, type AiTier } from '@/lib/duel/ai'
import { AI_TIER_LABELS } from '@/lib/duel/opponent'
import type { DuelMode } from '@/lib/duel/types'
import {
  isTierUnlocked,
  type MatchRecord,
  type MetaStats,
} from '@/lib/meta/stats'

const MODE_LABELS: Readonly<Record<DuelMode, string>> = {
  tap: 'Tap',
  guess: 'Guess',
}

const CARD =
  'rounded-2xl border border-border px-4 py-3 dark:border-border-dark'

const count = (n: number, one: string, many: string): string =>
  `${n} ${n === 1 ? one : many}`

export interface StatsScreenProps {
  readonly stats: MetaStats
  readonly onBack: () => void
}

/** Lifetime record: totals, streaks, the AI ladder and the latest matches. */
export function StatsScreen({
  stats,
  onBack,
}: StatsScreenProps): React.JSX.Element {
  const fresh = stats.matchesPlayed === 0
  return (
    <View className="flex-1">
      <PageHeader title="Stats" onBack={onBack} />
      <ScrollView contentContainerClassName="w-full max-w-sm gap-8 self-center px-6 py-6">
        {fresh ? (
          <View className={`items-center gap-2 py-6 ${CARD}`}>
            <AppText variant="heading">No matches yet</AppText>
            <AppText variant="muted" className="text-center">
              Finish a match and your record shows up here.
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

        <Section title="AI ladder">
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
      </ScrollView>
    </View>
  )
}

function Section({
  title,
  children,
}: {
  readonly title: string
  readonly children: React.ReactNode
}): React.JSX.Element {
  return (
    <View className="gap-3">
      <AppText variant="label" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  )
}

function Total({
  label,
  value,
}: {
  readonly label: string
  readonly value: number
}): React.JSX.Element {
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      className={`grow basis-[40%] gap-1 ${CARD}`}
    >
      <AppText variant="stat">{value}</AppText>
      <AppText variant="muted">{label}</AppText>
    </View>
  )
}

function TierRow({
  tier,
  stats,
  below,
}: {
  readonly tier: AiTier
  readonly stats: MetaStats
  readonly below: AiTier | null
}): React.JSX.Element {
  const label = AI_TIER_LABELS[tier]
  // Rookie is always open, so a locked tier always has one below it.
  if (below !== null && !isTierUnlocked(stats, tier)) {
    const unlockHint = `Beat ${AI_TIER_LABELS[below]} to unlock`
    return (
      <View
        accessible
        accessibilityLabel={`${label}, locked. ${unlockHint}`}
        accessibilityState={{ disabled: true }}
        className={`flex-row items-center justify-between border-dashed ${CARD}`}
      >
        {/* Dimmed by colour, not opacity: the unlock hint must stay readable. */}
        <Text className="text-base font-semibold text-muted-foreground dark:text-muted-foreground-dark">
          {label}
        </Text>
        <AppText variant="muted">{unlockHint}</AppText>
      </View>
    )
  }
  const { wins, losses } = stats.tiers[tier]
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${count(wins, 'win', 'wins')}, ${count(
        losses,
        'loss',
        'losses',
      )}`}
      className={`flex-row items-center justify-between ${CARD}`}
    >
      <AppText variant="heading">{label}</AppText>
      <AppText variant="body" className="tabular-nums">
        {`${wins} W · ${losses} L`}
      </AppText>
    </View>
  )
}

/** Solo reads from player 1's side (the phone's owner); hot-seat names the winner. */
function RecentMatch({
  match,
}: {
  readonly match: MatchRecord
}): React.JSX.Element {
  const rounds = count(match.rounds, 'round', 'rounds')
  const mode = MODE_LABELS[match.mode]
  const hotSeat = match.opponent === 'hotseat'
  const won = match.winner === 0
  const headline =
    match.opponent === 'hotseat'
      ? `Hot-seat · P${match.winner + 1} won`
      : `${won ? 'Win' : 'Loss'} vs ${AI_TIER_LABELS[match.opponent]} AI`
  const detail = hotSeat
    ? `${mode} · ${rounds} · P1 dealt ${match.damageDealt} · P2 dealt ${match.damageTaken}`
    : `${mode} · ${rounds} · dealt ${match.damageDealt} · took ${match.damageTaken}`
  const tone =
    hotSeat || won
      ? 'text-foreground dark:text-foreground-dark'
      : 'text-muted-foreground dark:text-muted-foreground-dark'
  return (
    <View testID="recent-match" className={`gap-1 ${CARD}`}>
      <Text className={`text-base font-semibold ${tone}`}>{headline}</Text>
      <AppText variant="muted">{detail}</AppText>
    </View>
  )
}
