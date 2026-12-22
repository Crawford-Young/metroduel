import { createContext, use, type ReactNode } from 'react'
import { ScrollView, View } from 'react-native'

import { useLargeText } from '@/hooks/useLargeText'

/**
 * What scrolls above the body: the HUD at large text, where it would fill the
 * screen if it stayed put. Null while the HUD is pinned above the stage.
 */
export const StageHeader = createContext<ReactNode>(null)

export interface MatchStageProps {
  readonly children: ReactNode
  /** Buttons for this screen; they sit in a bottom action area. */
  readonly actions?: ReactNode
}

/**
 * The area under the HUD: a top-aligned body and, below it, an action area.
 * The tap pad lives in the body and every follow-up button (Ready, Next
 * round, the victory actions) lives in the action area, so a stray tap where
 * the pad was misses them on all but the smallest screens. The body is
 * top-aligned so the pad's position doesn't depend on how tall the next
 * screen's action area is. At large text the actions scroll after the body:
 * pinned, they would leave no room to read it.
 */
export function MatchStage({
  children,
  actions,
}: MatchStageProps): React.JSX.Element {
  const header = use(StageHeader)
  const actionsScroll = useLargeText()
  const actionArea = actions ? (
    <View
      testID="match-actions"
      className="w-full items-center gap-3 px-6 pb-4 pt-3"
    >
      {actions}
    </View>
  ) : null
  return (
    <View className="flex-1">
      <ScrollView
        testID="match-stage-body"
        className="flex-1"
        contentContainerClassName="grow"
      >
        {header}
        <View className="grow items-center px-6 pb-6 pt-5">{children}</View>
        {actionsScroll ? actionArea : null}
      </ScrollView>
      {actionsScroll ? null : actionArea}
    </View>
  )
}
