import { View } from 'react-native'

import { Button } from './button'
import { AppText } from './text'

export interface PageHeaderProps {
  readonly title: string
  readonly onBack: () => void
}

/**
 * A sub-page's top bar: Back, then the page title, which drops under Back
 * when large text leaves it no room, and shrinks if it is still too wide. The
 * stack has no header.
 */
export function PageHeader({
  title,
  onBack,
}: PageHeaderProps): React.JSX.Element {
  return (
    <View className="w-full flex-row flex-wrap items-center gap-4 px-6 pb-2 pt-4">
      <Button
        label="Back"
        testID="page-back"
        variant="outline"
        className="px-4 py-2"
        onPress={onBack}
      />
      <AppText
        variant="title"
        accessibilityRole="header"
        numberOfLines={1}
        adjustsFontSizeToFit
        className="shrink"
      >
        {title}
      </AppText>
    </View>
  )
}
