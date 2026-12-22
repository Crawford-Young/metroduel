import { render, screen } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import { Screen } from '@/components/ui/screen'
import { setUpNativeStyles, styleOf } from '@/test-support/native-styles'
import colors from '@/theme/colors.json'

const METRICS = {
  frame: { x: 0, y: 0, width: 844, height: 390 },
  insets: { top: 10, right: 59, bottom: 21, left: 47 },
}
const PADDING = {
  paddingTop: 10,
  paddingRight: 59,
  paddingBottom: 21,
  paddingLeft: 47,
}

async function renderScreen(ui: React.ReactElement): Promise<void> {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>{ui}</SafeAreaProvider>,
  )
}

// Flat for the reason AppText's is; checked with no classes compiled, too.
it('Screen gives its element one flat style', async () => {
  await renderScreen(<Screen testID="screen" style={{ opacity: 0.5 }} />)

  expect(screen.getByTestId('screen').props.style).toEqual({
    ...PADDING,
    opacity: 0.5,
  })
})

describe('Screen', () => {
  setUpNativeStyles('components/ui/screen.tsx')

  it('pads all four sides by the safe-area insets', async () => {
    await renderScreen(<Screen testID="screen" />)

    expect(styleOf(screen.getByTestId('screen'))).toMatchObject(PADDING)
  })

  it("keeps the insets and the background under a caller's style", async () => {
    await renderScreen(
      <Screen testID="screen" style={{ opacity: 0.5 }} className="flex-1" />,
    )

    expect(styleOf(screen.getByTestId('screen'))).toMatchObject({
      ...PADDING,
      opacity: 0.5,
      backgroundColor: colors.background.DEFAULT,
    })
  })
})
