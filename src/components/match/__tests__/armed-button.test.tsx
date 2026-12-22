import { act, render, screen } from '@testing-library/react-native'

import { ArmedButton } from '@/components/match/armed-button'
import { ARMING_DELAY_MS } from '@/hooks/useArmed'
import { setUpNativeStyles, styleOf } from '@/test-support/native-styles'

setUpNativeStyles('components/ui/button.tsx')

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

describe('ArmedButton', () => {
  it.each([
    ['does not fade while it only arms', false, 1],
    ['fades when its caller disables it', true, 0.4],
  ])('%s', async (_name, disabled, opacity) => {
    await render(<ArmedButton label="Listen" disabled={disabled} />)
    const button = screen.getByRole('button', { name: 'Listen' })

    expect(button).toBeDisabled()
    expect(styleOf(button).opacity ?? 1).toBeCloseTo(opacity)

    await act(() => jest.advanceTimersByTime(ARMING_DELAY_MS))
    expect(styleOf(button).opacity ?? 1).toBeCloseTo(opacity)
  })
})
