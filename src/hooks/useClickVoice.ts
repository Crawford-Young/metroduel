import { create } from 'zustand'

import type { ClickVoiceId } from '@/lib/audio/voices'

interface ClickVoiceState {
  readonly voice: ClickVoiceId
  readonly pick: (voice: ClickVoiceId) => void
}

/**
 * The voice every click from now on is played in. Held in memory only, and only
 * the click-choice build (`pnpm build:clicks`) can change it.
 */
export const useClickVoice = create<ClickVoiceState>()((set) => ({
  voice: 'today',
  pick: (voice) => set({ voice }),
}))
