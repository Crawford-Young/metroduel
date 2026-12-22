import { act } from '@testing-library/react-native'
import { Dimensions } from 'react-native'

const PRESET_SCALE = Dimensions.get('window').fontScale

/** Sets the OS text size the app sees until the test ends; RN's Jest preset has 2. */
export async function setFontScale(fontScale: number): Promise<void> {
  await act(async () =>
    Dimensions.set({ window: { ...Dimensions.get('window'), fontScale } }),
  )
}

afterEach(() => setFontScale(PRESET_SCALE))
