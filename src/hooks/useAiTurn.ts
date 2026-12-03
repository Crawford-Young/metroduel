import { useEffect, useEffectEvent } from 'react'

import { aiAnswer, aiThinkMs, type AiTier } from '@/lib/duel/ai'
import type { DuelMode } from '@/lib/duel/types'

export interface UseAiTurnOptions {
  readonly tier: AiTier
  readonly mode: DuelMode
  readonly target: number
  readonly onSubmit: (answer: number) => void
  readonly rng?: () => number
}

/**
 * Plays the AI's turn: waits the tier's think time, then submits its answer.
 * The pending answer is dropped if the turn unmounts first.
 */
export function useAiTurn({
  tier,
  mode,
  target,
  onSubmit,
  rng = Math.random,
}: UseAiTurnOptions): void {
  const answer = useEffectEvent(() => {
    onSubmit(aiAnswer({ target, mode, tier, rng }))
  })
  const thinkMs = useEffectEvent(() => aiThinkMs(tier, rng))

  useEffect(() => {
    const timer = setTimeout(answer, thinkMs())
    return () => clearTimeout(timer)
  }, [tier, mode, target])
}
