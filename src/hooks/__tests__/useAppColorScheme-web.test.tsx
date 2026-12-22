import { act, renderHook } from '@testing-library/react-native'

import { useAppColorScheme } from '@/hooks/useAppColorScheme.web'
import { reportScheme } from '@/test-support/appearance'

jest.mock('react-native/Libraries/Utilities/Appearance', () =>
  jest.requireActual('@/test-support/appearance'),
)

// Untyped here: @types/react-dom is not installed.
const { renderToString } = jest.requireActual<{
  renderToString: (node: React.ReactNode) => string
}>('react-dom/server')

function Probe(): string {
  return useAppColorScheme()
}

describe('useAppColorScheme on web', () => {
  it('follows the browser live, and stops listening on unmount', async () => {
    reportScheme('light')
    const { result, unmount } = await renderHook(useAppColorScheme)
    expect(result.current).toBe('light')

    await act(async () => reportScheme('dark'))
    expect(result.current).toBe('dark')

    await unmount()
    await act(async () => reportScheme('light'))
    expect(result.current).toBe('dark')
  })

  it('renders static HTML dark, whatever the build machine reports', () => {
    reportScheme('light')
    expect(renderToString(<Probe />)).toBe('dark')
  })
})
