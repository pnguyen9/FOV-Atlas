/**
 * Words put together from several messages: the code picks whole messages and passes them the
 * names and figures they hold, so each language keeps its own word order.
 */

import { formatDegrees } from '../lib/degrees.ts'
import type { EyeDirection } from '../lib/measureSession.ts'
import type { Direction, Eye } from '../lib/submission.ts'
import type { HeadsetText } from '../lib/measureDrawer.ts'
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

/** A message's words on either side of one of its values. */
export interface AroundValue {
  readonly before: string
  readonly after: string
}

/** Stands for the value while `aroundValue` words the message; no message or value holds this character. */
const valueMarker = '\u0000'

/**
 * Cuts a message where one of its values goes, so a template can put an element there, such as a
 * link or a figure in bold, and each language still places it in its own word order. `message`
 * words the message with the value it is given. The message must hold that value exactly once,
 * which `sentences.test.ts` checks for every message cut here.
 */
export function aroundValue(message: (value: string) => string): AroundValue {
  const [before = '', ...rest] = message(valueMarker).split(valueMarker)
  return { before, after: rest.join('') }
}

/** One value of a message cut by `aroundValues`, with the message's words just before it. */
export interface ValueRun {
  readonly before: string
  readonly value: string
}

/** A message's words around several of its values, in the order the message places them. */
export interface AroundValues {
  readonly runs: readonly ValueRun[]
  readonly after: string
}

/**
 * Cuts a message at each of several values, so a template can put each value in an element, such
 * as bold text, and each language still places them in its own word order. `message` words the
 * message with the values it is given. The message must hold each value exactly once, which
 * `sentences.test.ts` checks for every message cut here.
 */
export function aroundValues<Name extends string>(
  message: (values: Readonly<Record<Name, string>>) => string,
  values: Readonly<Record<Name, string>>,
): AroundValues {
  const names = Object.keys(values) as Name[]
  const markers = Object.fromEntries(names.map((name, nameIndex) => [name, `${valueMarker}${String(nameIndex)}${valueMarker}`]))
  // The cuts alternate between the message's words and the index of the value that follows them.
  const cuts = message(markers as Record<Name, string>).split(valueMarker)
  const runs: ValueRun[] = []
  for (let cutIndex = 1; cutIndex < cuts.length; cutIndex += 2) {
    const name = names.at(Number(cuts.at(cutIndex)))
    runs.push({ before: cuts.at(cutIndex - 1) ?? '', value: name === undefined ? '' : wordsFor(values, name) })
  }
  return { runs, after: cuts.at(-1) ?? '' }
}
