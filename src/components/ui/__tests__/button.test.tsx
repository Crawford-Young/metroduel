import { render, screen } from '@testing-library/react-native'

import { Button } from '@/components/ui/button'
import { setUpNativeStyles, styleOf } from '@/test-support/native-styles'

const MIN_TARGET = 44

describe('Button', () => {
  setUpNativeStyles(
    'components/ui/button.tsx',
    'components/ui/min-target.ts',
    // Compiles the caller's class below.
    'components/ui/__tests__/button.test.tsx',
  )

  it.each([undefined, 'px-4 py-2', 'w-56'])(
    'is at least 44 pt tall with className %s',
    async (className) => {
      await render(<Button label="Back" className={className} />)

      expect(styleOf(screen.getByRole('button')).minHeight).toBe(MIN_TARGET)
    },
  )

  it('follows a taller min-h-* from the caller', async () => {
    await render(<Button label="Start" className="min-h-16" />)

    expect(styleOf(screen.getByRole('button')).minHeight).toBe(56)
  })

  it('shows the label as written, with no letter-spacing', async () => {
    await render(<Button label="Start match" />)

    const label = styleOf(screen.getByText('Start match'))
    expect(label.textTransform).toBeUndefined()
    expect(label.letterSpacing).toBeUndefined()
  })

  it('lets a large Dynamic Type label wrap and grow the button', async () => {
    await render(<Button label="Privacy options" />)

    const label = screen.getByText('Privacy options')
    expect(label.props.numberOfLines).toBeUndefined()
    expect(label.props.allowFontScaling).not.toBe(false)
    expect(styleOf(label).textAlign).toBe('center')
    expect(styleOf(screen.getByRole('button')).height).toBeUndefined()
  })
})
