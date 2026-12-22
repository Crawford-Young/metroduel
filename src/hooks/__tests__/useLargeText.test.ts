import { renderHook } from '@testing-library/react-native'

import { useLargeText } from '@/hooks/useLargeText'
import { setFontScale } from '@/test-support/font-scale'

describe('useLargeText', () => {
  it.each([
    ['the default size', 1, false],
    ['the largest ordinary size', 1.353, false],
    ['the smallest accessibility size', 1.786, true],
  ])('at %s', async (_name, fontScale, expected) => {
    await setFontScale(fontScale)
    const { result } = await renderHook(() => useLargeText())

    expect(result.current).toBe(expected)
  })

  it('follows a change while the app is open', async () => {
    await setFontScale(1)
    const { result } = await renderHook(() => useLargeText())
    await setFontScale(2)

    expect(result.current).toBe(true)
  })
})
