import { act, render, screen } from '@testing-library/react-native'

import { SettingsScreen } from '@/components/settings/settings-screen'
import { reportScheme } from '@/test-support/appearance'
import colors from '@/theme/colors.json'

jest.mock('react-native/Libraries/Utilities/Appearance', () =>
  jest.requireActual('@/test-support/appearance'),
)

/** The colour RN hands the native switch for its "on" track. */
function onTrack(): unknown {
  return screen.getAllByRole('switch')[0].props.onTintColor
}

it('colours the switches for the app’s scheme: dark until the OS says light', async () => {
  await render(
    <SettingsScreen
      settings={{ sound: true, haptics: true }}
      onChangeSettings={jest.fn()}
      onResetStats={jest.fn()}
      ads={{
        currentConsent: async () => ({
          canRequestAds: true,
          privacyOptionsRequired: false,
        }),
        openPrivacyOptions: jest.fn(),
      }}
      onBack={jest.fn()}
    />,
  )
  expect(onTrack()).toBe(colors.accent.dark)

  await act(async () => reportScheme('light'))
  expect(onTrack()).toBe(colors.accent.DEFAULT)
})
