import type { ReactNode } from 'react'
import { ScrollView, View } from 'react-native'

export interface MatchStageProps {
  readonly children: ReactNode
  /** Buttons for this screen; they sit in a bottom action area. */
  readonly actions?: ReactNode
}

/**
 * The area under the HUD: a top-aligned body and, below it, an action area.
 * The tap pad lives in the body and every follow-up button (Ready, Next
 * round, the victory actions) lives in the action area, so a stray tap where
 * the pad was can't land on one. The body is top-aligned so the pad's
 * position doesn't depend on how tall the next screen's action area is.
 */
export function MatchStage({
  children,
  actions,
}: MatchStageProps): React.JSX.Element {
  return (
    <View className="flex-1">
      <ScrollView
        testID="match-stage-body"
        className="flex-1"
        contentContainerClassName="grow items-center px-6 pb-6 pt-8"
      >
        {children}
      </ScrollView>
      {actions ? (
        <View
          testID="match-actions"
          className="w-full items-center gap-3 px-6 pb-4 pt-3"
        >
          {actions}
        </View>
      ) : null}
    </View>
  )
}
