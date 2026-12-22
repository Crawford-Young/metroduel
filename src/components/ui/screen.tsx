import { StyleSheet, View, type ViewProps } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

/** Full-height, safe-area-padded page on the theme background. */
export function Screen({
  children,
  style,
  className = '',
  ...rest
}: ViewProps): React.JSX.Element {
  const insets = useSafeAreaInsets()
  return (
    <View
      className={`flex-1 bg-background dark:bg-background-dark ${className}`}
      // Flat for the reason AppText's is.
      style={StyleSheet.flatten([
        {
          paddingTop: insets.top,
          paddingRight: insets.right,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
        },
        style,
      ])}
      {...rest}
    >
      {children}
    </View>
  )
}
