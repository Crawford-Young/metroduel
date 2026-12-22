import { useWindowDimensions } from 'react-native'

// iOS's ordinary text sizes end at 1.353; the accessibility sizes start at 1.786.
const LARGE_TEXT_SCALE = 1.5

/**
 * True at iOS's accessibility text sizes, where two cards side by side get too
 * narrow for a single word. Stack them then.
 */
export function useLargeText(): boolean {
  return useWindowDimensions().fontScale > LARGE_TEXT_SCALE
}
