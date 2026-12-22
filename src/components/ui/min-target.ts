// In px on purpose: NativeWind's native rem is 14, so min-h-11 is only 38.5 pt.
const MIN_TARGET = 'min-h-[44px]'

/**
 * The 44 pt touch-target floor, unless the caller sets its own `min-h-*`: on
 * native an arbitrary value beats a scale class whatever the order, so adding
 * both would silently shrink the caller's.
 */
export function minTarget(className: string): string {
  return /(^|\s)min-h-/.test(className) ? '' : MIN_TARGET
}
