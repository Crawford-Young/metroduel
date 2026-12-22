import { Button, type ButtonProps } from '@/components/ui/button'
import { useArmed } from '@/hooks/useArmed'

/**
 * A Button that ignores presses for a moment after it appears, because a
 * second tap on the button that led here can land on it. It doesn't fade
 * meanwhile, which would flash on every screen change; it still fades when
 * the caller disables it.
 */
export function ArmedButton({
  disabled,
  ...rest
}: Omit<ButtonProps, 'dimmed'>): React.JSX.Element {
  const armed = useArmed()
  return (
    <Button
      {...rest}
      disabled={!armed || disabled}
      dimmed={Boolean(disabled)}
    />
  )
}
