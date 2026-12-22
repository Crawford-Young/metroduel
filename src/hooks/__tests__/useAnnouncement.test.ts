import { renderHook } from '@testing-library/react-native'
import { AccessibilityInfo, Platform } from 'react-native'

import { useAnnouncement } from '@/hooks/useAnnouncement'

const announce = jest.spyOn(
  AccessibilityInfo,
  'announceForAccessibilityWithOptions',
)

beforeEach(() => announce.mockReset())
afterEach(() => jest.restoreAllMocks())

const render = (
  message: string | null,
): Promise<{ rerender: (next: string | null) => Promise<void> }> =>
  renderHook((next: string | null) => useAnnouncement(next), {
    initialProps: message,
  })

describe('useAnnouncement', () => {
  it('speaks once per message, after whatever VoiceOver is saying', async () => {
    const { rerender } = await render('P1 wins the round.')
    await rerender('P1 wins the round.')

    expect(announce).toHaveBeenCalledTimes(1)
    expect(announce).toHaveBeenCalledWith('P1 wins the round.', { queue: true })
  })

  it('says nothing for null, and repeats a message that comes back', async () => {
    const { rerender } = await render(null)
    expect(announce).not.toHaveBeenCalled()

    await rerender('No reward')
    await rerender(null)
    await rerender('No reward')
    expect(announce).toHaveBeenCalledTimes(2)
  })

  it('leaves Android to its live regions, so nothing is spoken twice', async () => {
    jest.replaceProperty(Platform, 'OS', 'android')
    await render('P1 wins the round.')
    expect(announce).not.toHaveBeenCalled()
  })
})
