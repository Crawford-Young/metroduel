import { render, screen } from '@testing-library/react-native'

import { AppText } from '@/components/ui/text'
import { setUpNativeStyles, styleOf } from '@/test-support/native-styles'

describe('AppText', () => {
  setUpNativeStyles('components/ui/text.tsx')

  it.each(['stat', 'number', 'display'] as const)(
    '%s sets its digits in equal widths on native',
    async (variant) => {
      await render(<AppText variant={variant}>120</AppText>)

      expect(styleOf(screen.getByText('120')).fontVariant).toEqual([
        'tabular-nums',
      ])
    },
  )

  it('leaves the other variants proportional', async () => {
    await render(<AppText variant="heading">Rookie</AppText>)

    expect(styleOf(screen.getByText('Rookie')).fontVariant).toBeUndefined()
  })

  it("merges a caller's style with the variant", async () => {
    await render(
      <AppText variant="number" style={{ opacity: 0.5 }}>
        120
      </AppText>,
    )

    expect(styleOf(screen.getByText('120'))).toMatchObject({
      opacity: 0.5,
      fontVariant: ['tabular-nums'],
      fontWeight: '700',
    })
  })
})
