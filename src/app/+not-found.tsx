import { router } from 'expo-router'
import { ScrollView, View } from 'react-native'

import { Button } from '@/components/ui/button'
import { Screen } from '@/components/ui/screen'
import { AppText } from '@/components/ui/text'

/** A link to nowhere. Without this route Expo shows its developer page. */
export default function NotFoundRoute(): React.JSX.Element {
  return (
    <Screen>
      <ScrollView contentContainerClassName="grow items-center justify-center gap-10 px-6 py-8">
        <View className="max-w-full items-center gap-2">
          <AppText
            variant="title"
            accessibilityRole="header"
            className="text-center"
          >
            Page not found
          </AppText>
          <AppText variant="muted" className="text-center">
            This link does not open anything in MetroDuel.
          </AppText>
        </View>
        <Button
          label="Back to menu"
          className="max-w-full px-6 py-4"
          onPress={() => router.dismissTo('/')}
        />
      </ScrollView>
    </Screen>
  )
}
