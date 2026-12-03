import { useState } from 'react'
import { View } from 'react-native'

import { Button } from '@/components/ui/button'
import { Choice, ChoiceGroup } from '@/components/ui/choice'
import { AppText } from '@/components/ui/text'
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

export interface MatchSetupProps {
  readonly stats: MetaStats
  readonly onStart: (config: MatchConfig) => void
}

/** Pick a mode and an opponent (an unlocked AI tier, or hot-seat), then start. */
export function MatchSetup({
  stats,
  onStart,
}: MatchSetupProps): React.JSX.Element {
  const [mode, setMode] = useState<DuelMode>('tap')
  const [solo, setSolo] = useState(true)
  const [tier, setTier] = useState<AiTier>(() => highestUnlockedTier(stats))

  return (
    <View className="w-full max-w-sm items-center gap-7">
      <View className="items-center gap-1">
        <AppText variant="title">New Match</AppText>
        <AppText variant="label">First to 0 HP</AppText>
      </View>

      <ChoiceGroup label="Game mode">
        {MODES.map((m) => (
          <Choice
            key={m.id}
            title={m.label}
            hint={m.hint}
            selected={mode === m.id}
            onSelect={() => setMode(m.id)}
          />
        ))}
      </ChoiceGroup>

      <ChoiceGroup label="Opponent" className="flex-row gap-3">
        <Choice
          title="Solo vs AI"
          hint="You against the AI ladder."
          selected={solo}
          onSelect={() => setSolo(true)}
          className="flex-1"
        />
        <Choice
          title="Hot-seat"
          hint="2 players, one phone."
          selected={!solo}
          onSelect={() => setSolo(false)}
          className="flex-1"
        />
      </ChoiceGroup>

      {solo ? (
        <ChoiceGroup label="AI tier" className="flex-row flex-wrap gap-3">
          {AI_TIERS.map((t, i) => {
            const label = AI_TIER_LABELS[t]
            if (isTierUnlocked(stats, t)) {
              return (
                <Choice
                  key={t}
                  title={label}
                  selected={tier === t}
                  onSelect={() => setTier(t)}
                  className="min-h-16 grow basis-[40%] justify-center"
                />
              )
            }
            const unlockHint = `Beat ${AI_TIER_LABELS[AI_TIERS[i - 1]]} to unlock`
            return (
              <Choice
                key={t}
                title={label}
                hint={unlockHint}
                selected={false}
                disabled
                onSelect={() => setTier(t)}
                accessibilityLabel={`${label}, locked`}
                accessibilityHint={unlockHint}
                className="min-h-16 grow basis-[40%] justify-center"
              />
            )
          })}
        </ChoiceGroup>
      ) : null}

      <Button
        label="Start Match"
        onPress={() => onStart({ mode, opponent: solo ? tier : 'hotseat' })}
      />
    </View>
  )
}
