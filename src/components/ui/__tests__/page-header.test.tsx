import { fireEvent, render, screen } from '@testing-library/react-native'

import { PageHeader } from '@/components/ui/page-header'
import { setUpNativeStyles, styleOf } from '@/test-support/native-styles'

describe('PageHeader', () => {
  setUpNativeStyles(
    'components/ui/page-header.tsx',
    'components/ui/button.tsx',
    'components/ui/min-target.ts',
  )

  it('has a 44 pt Back button and a header title', async () => {
    const onBack = jest.fn()
    await render(<PageHeader title="Stats" onBack={onBack} />)

    const back = screen.getByRole('button', { name: 'Back' })
    expect(styleOf(back).minHeight).toBe(44)
    await fireEvent.press(back)
    expect(onBack).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('header', { name: 'Stats' })).toBeOnTheScreen()
  })
})
