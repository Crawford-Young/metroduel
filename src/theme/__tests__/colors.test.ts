import appConfig from '../../../app.json'
import colors from '../colors.json'

type Token = keyof typeof colors
type Theme = 'DEFAULT' | 'dark'

// WCAG 2.2: 1.4.3 for text, 1.4.11 for the outline that marks a control.
const TEXT_MIN = 4.5
const OUTLINE_MIN = 3

/** Every foreground the primitives and the HP bar draw, on its surface. */
const PAIRS: readonly (readonly [Token, Token, number])[] = [
  ['foreground', 'background', TEXT_MIN],
  ['foreground', 'muted', TEXT_MIN],
  ['muted-foreground', 'background', TEXT_MIN],
  ['muted-foreground', 'muted', TEXT_MIN],
  ['accent', 'background', TEXT_MIN],
  ['accent', 'muted', TEXT_MIN],
  ['danger', 'background', TEXT_MIN],
  // The fill of a low health bar; the accent fill is covered above.
  ['danger', 'muted', OUTLINE_MIN],
  // Button labels.
  ['background', 'accent', TEXT_MIN],
  ['background', 'danger', TEXT_MIN],
  ['border', 'background', OUTLINE_MIN],
  ['border', 'muted', OUTLINE_MIN],
]

/** Relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (light + 0.05) / (dark + 0.05)
}

const CASES = (['DEFAULT', 'dark'] as const).flatMap((theme: Theme) =>
  PAIRS.map(([ink, surface, min]) => ({
    name: `${ink} on ${surface} (${theme === 'dark' ? 'dark' : 'light'})`,
    ratio: contrast(colors[ink][theme], colors[surface][theme]),
    min,
  })),
)

describe('colour tokens', () => {
  it('measures contrast the WCAG way', () => {
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21)
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
  })

  it.each(CASES)('$name reads at $min:1 or better', ({ ratio, min }) => {
    expect(ratio).toBeGreaterThanOrEqual(min)
  })

  it('uses emerald as the accent', () => {
    expect(colors.accent).toEqual({ DEFAULT: '#047857', dark: '#10b981' })
  })
})

describe('splash screen', () => {
  it('opens on the dark background token', () => {
    expect(appConfig.expo.plugins).toContainEqual([
      'expo-splash-screen',
      expect.objectContaining({ backgroundColor: colors.background.dark }),
    ])
  })
})
