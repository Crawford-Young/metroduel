import { CLICK_AUDIO_SESSION } from '@/lib/audio/session'

describe('CLICK_AUDIO_SESSION', () => {
  it('is the chosen policy: audible with the silent switch, exclusive while clicking', () => {
    expect(CLICK_AUDIO_SESSION.category).toBe('playback')
    expect(CLICK_AUDIO_SESSION.options ?? []).not.toContain('mixWithOthers')
  })

  it('spells out every key the iOS bridge would otherwise turn into nil', () => {
    expect(CLICK_AUDIO_SESSION.mode).toBe('default')
    expect(CLICK_AUDIO_SESSION.options).toEqual([])
  })

  it('lets the paused app resume when the session ends', () => {
    expect(CLICK_AUDIO_SESSION.notifyOthersOnDeactivation).toBe(true)
  })
})
