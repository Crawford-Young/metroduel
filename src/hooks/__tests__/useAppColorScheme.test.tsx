import { act, render, screen } from '@testing-library/react-native'
import { Text, View } from 'react-native'

import { useAppColorScheme } from '@/hooks/useAppColorScheme'
import { reportScheme } from '@/test-support/appearance'
import { setUpNativeStyles, styleOf } from '@/test-support/native-styles'
import colors from '@/theme/colors.json'

// Starts at null: the OS reported no preference before the app loaded.
jest.mock('react-native/Libraries/Utilities/Appearance', () =>
  jest.requireActual('@/test-support/appearance'),
)

function Probe(): React.JSX.Element {
  return (
    <View testID="surface" className="bg-background dark:bg-background-dark">
      <Text>{useAppColorScheme()}</Text>
    </View>
  )
}

/** The hook's answer next to what NativeWind's `dark:` classes resolved to. */
function shown(): { hook: 'light' | 'dark'; classes: 'light' | 'dark' } {
  const { backgroundColor } = styleOf(screen.getByTestId('surface'))
  return {
    hook: screen.queryByText('light') ? 'light' : 'dark',
    classes: backgroundColor === colors.background.dark ? 'dark' : 'light',
  }
}

const DARK = { hook: 'dark', classes: 'dark' }
const LIGHT = { hook: 'light', classes: 'light' }

describe('useAppColorScheme', () => {
  setUpNativeStyles('hooks/__tests__/useAppColorScheme.test.tsx')

  it('is dark without a preference, then follows the OS live', async () => {
    await render(<Probe />)
    expect(shown()).toEqual(DARK)

    await act(async () => reportScheme('light'))
    expect(shown()).toEqual(LIGHT)

    await act(async () => reportScheme('dark'))
    expect(shown()).toEqual(DARK)
  })

  it.each([null, 'unspecified'] as const)(
    'goes back to dark when the preference goes away (%s)',
    async (none) => {
      await render(<Probe />)
      await act(async () => reportScheme('light'))

      await act(async () => reportScheme(none))

      expect(shown()).toEqual(DARK)
    },
  )
})
