import { fireEvent, render, screen } from '@testing-library/react-native'

import { Choice, ChoiceGroup } from '@/components/ui/choice'
import { setUpNativeStyles, styleOf } from '@/test-support/native-styles'
import colors from '@/theme/colors.json'

describe.each(['card', 'pill'] as const)('Choice (%s)', (variant) => {
  setUpNativeStyles('components/ui/choice.tsx', 'components/ui/min-target.ts')

  it('marks the pick with the ring and tint alone, so nothing shifts', async () => {
    await render(
      <ChoiceGroup label="Mode" className="flex-row gap-3">
        <Choice variant={variant} title="Tap" selected onSelect={jest.fn()} />
        <Choice
          variant={variant}
          title="Guess"
          selected={false}
          onSelect={jest.fn()}
        />
      </ChoiceGroup>,
    )

    const picked = styleOf(screen.getByRole('radio', { name: 'Tap' }))
    const other = styleOf(screen.getByRole('radio', { name: 'Guess' }))
    expect(picked).toEqual({
      ...other,
      borderColor: colors.accent.DEFAULT,
      backgroundColor: colors.muted.DEFAULT,
    })
    expect(other.borderColor).toBe(colors.border.DEFAULT)
    expect(other.borderWidth).toBe(2)
  })

  it('is a radio of at least 44 pt that fills the height of its row', async () => {
    const onSelect = jest.fn()
    await render(
      <Choice
        variant={variant}
        title="Tap"
        selected={false}
        onSelect={onSelect}
      />,
    )

    const radio = screen.getByRole('radio', { name: 'Tap', checked: false })
    expect(styleOf(radio)).toMatchObject({
      minHeight: 44,
      alignSelf: 'stretch',
    })
    await fireEvent.press(radio)
    expect(onSelect).toHaveBeenCalledTimes(1)
  })
})

describe('Choice height', () => {
  setUpNativeStyles(
    'components/ui/min-target.ts',
    // Compiles the caller's class below.
    'components/ui/__tests__/choice.test.tsx',
  )

  it('follows a taller min-h-* from the caller', async () => {
    await render(
      <Choice
        title="Rookie"
        className="min-h-16"
        selected
        onSelect={jest.fn()}
      />,
    )

    expect(styleOf(screen.getByRole('radio')).minHeight).toBe(56)
  })
})

describe('Choice hint', () => {
  it('is shown on a card', async () => {
    await render(
      <Choice title="Tap" hint="Tap along." selected onSelect={jest.fn()} />,
    )

    expect(screen.getByText('Tap along.')).toBeOnTheScreen()
  })

  it('is spoken but not drawn on a pill', async () => {
    await render(
      <Choice
        variant="pill"
        title="Tap"
        hint="Tap along."
        selected
        onSelect={jest.fn()}
      />,
    )

    expect(screen.queryByText('Tap along.')).toBeNull()
    expect(screen.getByRole('radio', { name: 'Tap' })).toHaveProp(
      'accessibilityHint',
      'Tap along.',
    )
  })
})
