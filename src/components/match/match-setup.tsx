import { useState } from 'react'
import { ScrollView, View } from 'react-native'

import { Button } from '@/components/ui/button'
import { Choice, ChoiceGroup } from '@/components/ui/choice'
import { PageHeader } from '@/components/ui/page-header'
import { AppText } from '@/components/ui/text'
import { useLargeText } from '@/hooks/useLargeText'
import { AI_TIERS, type AiTier } from '@/lib/duel/ai'
import { AI_TIER_LABELS, highestUnlockedTier } from '@/lib/duel/opponent'
import type { DuelMode } from '@/lib/duel/types'
import { isTierUnlocked, type MetaStats, type Opponent } from '@/lib/meta/stats'

export interface MatchConfig {
  readonly mode: DuelMode
  readonly opponent: Opponent
}

interface ModeOption {
  readonly id: DuelMode
  readonly label: string
  readonly hint: string
}

// Copy from the web DuelSetup.
const MODES: readonly ModeOption[] = [
  {
    id: 'tap',
    label: 'Tap the BPM',
    hint: 'A number appears — tap that tempo.',
  },
  {
    id: 'guess',
    label: 'Guess the BPM',
    hint: 'Hear a tempo — guess the number.',
  },
]

interface OpponentOption {
  readonly solo: boolean
  readonly label: string
  readonly hint: string
}

const OPPONENTS: readonly OpponentOption[] = [
  { solo: true, label: 'Solo vs AI', hint: 'You against the AI ladder.' },
  { solo: false, label: 'Hot-seat', hint: '2 players, one phone.' },
]

// Every card is a name over one word ("Open" or "Locked"), so all four stay the
// same height at any text size.
const TIER_CARD = 'min-h-[80px] grow'

export interface MatchSetupProps {
  readonly stats: MetaStats
  readonly onStart: (config: MatchConfig) => void
  readonly onBack: () => void
}

/** Pick a mode and an opponent (an unlocked AI tier, or hot-seat), then start. */
export function MatchSetup({
  stats,
  onStart,
  onBack,
}: MatchSetupProps): React.JSX.Element {
  const [mode, setMode] = useState<DuelMode>('tap')
  const [solo, setSolo] = useState(true)
  const [tier, setTier] = useState<AiTier>(() => highestUnlockedTier(stats))
  const largeText = useLargeText()
  const tierCard = `${TIER_CARD} ${largeText ? 'basis-full' : 'basis-[40%]'}`
  // Rookie is always open, so a locked tier always has one below it.
  const nextLocked = AI_TIERS.findIndex((t) => !isTierUnlocked(stats, t))

  const start = (
    <View className="w-full max-w-[480px] gap-3 self-center px-6 pb-8 pt-3">
      <AppText variant="label" className="text-center">
        First to 0 HP
      </AppText>
      <Button
        label="Start match"
        className="w-full px-6 py-4"
        onPress={() => onStart({ mode, opponent: solo ? tier : 'hotseat' })}
      />
    </View>
  )

  // Start stays in view on a phone too short for every choice. At large text it
  // scrolls after them: pinned, it would leave no room to read them.
  return (
    <View className="flex-1">
      <ScrollView
        testID="setup-scroll"
        className="flex-1"
        contentContainerClassName="grow"
      >
        <PageHeader title="New match" onBack={onBack} />

        <View className="w-full max-w-[480px] grow gap-7 self-center px-6 pb-5 pt-6">
          <PillGroup
            label="Game mode"
            options={MODES}
            isPicked={(m) => m.id === mode}
            onPick={(m) => setMode(m.id)}
          />
          <PillGroup
            label="Opponent"
            options={OPPONENTS}
            isPicked={(o) => o.solo === solo}
            onPick={(o) => setSolo(o.solo)}
          />

          {solo ? (
            <View className="gap-2">
              <ChoiceGroup label="AI tier" className="flex-row flex-wrap gap-3">
                {AI_TIERS.map((t, i) => {
                  const label = AI_TIER_LABELS[t]
                  if (isTierUnlocked(stats, t)) {
                    return (
                      <Choice
                        key={t}
                        title={label}
                        hint="Open"
                        selected={tier === t}
                        onSelect={() => setTier(t)}
                        className={tierCard}
                      />
                    )
                  }
                  return (
                    <Choice
                      key={t}
                      title={label}
                      hint="Locked"
                      selected={false}
                      disabled
                      onSelect={() => setTier(t)}
                      accessibilityLabel={`${label}, locked`}
                      accessibilityHint={`Beat ${AI_TIER_LABELS[AI_TIERS[i - 1]]} to unlock`}
                      className={tierCard}
                    />
                  )
                })}
              </ChoiceGroup>
              {/* Here rather than on the cards, which hold one word each. */}
              {nextLocked > 0 ? (
                <AppText variant="muted">
                  {`Beat ${AI_TIER_LABELS[AI_TIERS[nextLocked - 1]]} to unlock ${AI_TIER_LABELS[AI_TIERS[nextLocked]]}.`}
                </AppText>
              ) : null}
            </View>
          ) : null}
        </View>
        {largeText ? start : null}
      </ScrollView>
      {largeText ? null : start}
    </View>
  )
}

interface PillOption {
  readonly label: string
  readonly hint: string
}

interface PillGroupProps<T extends PillOption> {
  readonly label: string
  readonly options: readonly T[]
  readonly isPicked: (option: T) => boolean
  readonly onPick: (option: T) => void
}

/**
 * Two pills side by side (stacked at large text), then the picked one's hint: a
 * pill only speaks it.
 */
function PillGroup<T extends PillOption>({
  label,
  options,
  isPicked,
  onPick,
}: PillGroupProps<T>): React.JSX.Element {
  const width = useLargeText() ? 'basis-full' : ''
  return (
    <View className="gap-2">
      <ChoiceGroup label={label} className="flex-row flex-wrap gap-3">
        {options.map((option) => (
          <Choice
            key={option.label}
            variant="pill"
            title={option.label}
            // The picked one's is drawn below, where it is read out too.
            hint={isPicked(option) ? undefined : option.hint}
            selected={isPicked(option)}
            onSelect={() => onPick(option)}
            className={width}
          />
        ))}
      </ChoiceGroup>
      <AppText variant="muted">{options.find(isPicked)?.hint}</AppText>
    </View>
  )
}
