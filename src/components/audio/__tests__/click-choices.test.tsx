import { fireEvent, render, screen } from '@testing-library/react-native'

import { ClickChoices } from '@/components/audio/click-choices'
import { useClickVoice } from '@/hooks/useClickVoice'
import { setUpNativeStyles, styleOf } from '@/test-support/native-styles'

const LABELS = ["Today's", 'Wood block', 'Soft tick', 'Bright beep']

afterEach(() => {
  useClickVoice.setState(useClickVoice.getInitialState(), true)
})

async function renderChoices() {
  /** The voice in force at the moment each preview started. */
  const previews: [string, number, number][] = []
  const play = jest.fn(async (bpm: number, beats: number) => {
    previews.push([useClickVoice.getState().voice, bpm, beats])
    return true
  })
  await render(<ClickChoices useTempoPlaybackImpl={() => ({ play })} />)
  return previews
}

const radio = (name: string) => screen.getByRole('radio', { name })

describe('click choices', () => {
  setUpNativeStyles(
    'components/audio/click-choices.tsx',
    'components/ui/choice.tsx',
    'components/ui/min-target.ts',
  )

  it('keeps every choice at least 44 pt tall, with room for its words', async () => {
    await renderChoices()

    for (const label of LABELS) {
      expect(styleOf(radio(label))).toMatchObject({
        minHeight: 44,
        // A quarter of 320 pt holds "Bright" only with the pill's padding cut.
        paddingLeft: 3.5,
        paddingRight: 3.5,
        paddingTop: 0,
        paddingBottom: 0,
      })
    }
  })

  it('is a named radio group, starting on today’s click', async () => {
    await renderChoices()

    expect(screen.getByLabelText('Click sound').props.accessibilityRole).toBe(
      'radiogroup',
    )
    for (const label of LABELS) {
      const checked = label === "Today's"
      expect(screen.getByRole('radio', { name: label, checked })).toBeVisible()
    }
  })

  it('picks a voice and plays four beats of it at 120 bpm', async () => {
    const previews = await renderChoices()

    await fireEvent.press(radio('Wood block'))
    expect(radio('Wood block')).toBeChecked()
    expect(radio("Today's")).not.toBeChecked()

    await fireEvent.press(radio("Today's"))
    expect(previews).toEqual([
      ['wood', 120, 4],
      ['today', 120, 4],
    ])
  })
})
