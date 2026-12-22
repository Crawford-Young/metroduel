import { render, screen } from '@testing-library/react-native'

import { AppText } from '@/components/ui/text'
import { setUpNativeStyles, styleOf } from '@/test-support/native-styles'

// On web NativeWind adds its classes to an array style in place, so they pile
// up on every render. Checked with no classes compiled: compiling flattens styles.
it('AppText gives its element one flat style', async () => {
  await render(
    <AppText variant="number" style={{ opacity: 0.5 }}>
      120
    </AppText>,
  )

  expect(screen.getByText('120').props.style).toEqual({
    opacity: 0.5,
    fontVariant: ['tabular-nums'],
  })
})

describe('AppText', () => {
  setUpNativeStyles('components/ui/text.tsx')

  it.each([
    ['title', 2.5],
    ['number', 2.5],
    ['display', 2],
    ['body', undefined],
  ] as const)(
    '%s grows with the OS text size up to %s',
    async (variant, cap) => {
      await render(<AppText variant={variant}>120</AppText>)

      expect(screen.getByText('120').props.maxFontSizeMultiplier).toBe(cap)
    },
  )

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
