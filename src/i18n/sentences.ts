/**
 * Words put together from several messages: the code picks whole messages and passes them the
 * names and figures they hold, so each language keeps its own word order.
 */

import { formatDegrees } from '../lib/degrees.ts'
import type { EyeDirection } from '../lib/measureSession.ts'
import type { Direction, Eye } from '../lib/submission.ts'
import type { HeadsetText } from '../lib/webxrMeasure.ts'
import { wordsFor, type Messages } from './messages.ts'

/** What a pointed-at dot says: the direction and the angle there, and the eye for a one-eye angle. */
export function dotLabel(words: Messages['radar'], direction: Direction, degrees: number, eye?: Eye): string {
  const named = { direction: wordsFor(words.directionNames, direction), degrees: formatDegrees(degrees) }
  return eye === undefined ? words.dotLabel(named) : words.dotLabelOneEye({ ...named, eye })
}

/** The warning for a model whose units report drawn pictures up to `degrees` apart. */
export function unitDifferenceSentence(words: Messages['renderedAverage'], degrees: number): string {
  return words.unitDifference({ degrees: formatDegrees(degrees) })
}

/** The sentence listing the directions a finished measure left out. */
export function leftOutSentence(words: Messages['measure'], unsettled: readonly EyeDirection[]): string {
  const listed = unsettled.map(({ eye, direction }) =>
    words.leftOutDirection({ eye, direction: wordsFor(words.leftOutDirectionNames, direction) }),
  )
  return words.leftOut({ directions: listed.join(words.leftOutSeparator) })
}

/** The headset's messages, line by line. */
export function headsetLines(words: Messages['headset']): HeadsetText {
  const lines = (message: string): string[] => message.split('\n')
  return { head: lines(words.head), controller: lines(words.controller), 'no-press': lines(words['no-press']) }
}
