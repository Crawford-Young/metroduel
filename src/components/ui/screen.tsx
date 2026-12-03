import { View, type ViewProps } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

/** Full-height, safe-area-padded page on the theme background. */
export function Screen({ children, ...rest }: ViewProps): React.JSX.Element {
  const insets = useSafeAreaInsets()
  return (
    <View
      className="flex-1 bg-background dark:bg-background-dark"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
      {...rest}
    >
      {children}
    </View>
  )
}
