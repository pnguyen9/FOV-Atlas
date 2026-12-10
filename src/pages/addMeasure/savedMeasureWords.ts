/** Why a measure saved from FOV Atlas couldn't be opened, in words. */

import type { AddMeasureMessages } from '../../i18n/messages.ts'
import { wordsFor } from '../../i18n/messages.ts'
import type { MeasureFileError } from '../../lib/measureFile.ts'

export type SavedMeasureError = MeasureFileError | 'file-too-large' | 'file-unreadable'

type SavedWords = AddMeasureMessages['saved']
/**
 * The problems worded with a reason of their own; any other breaks one of the rules every measure follows.
 * tests/unit/messages.test.ts pins the reasons' keys, so the fallback to `otherReason` covers exactly `SubmissionError`.
 */
type ReasonedError = keyof SavedWords['reasons']

const hasOwnReason = (reasons: SavedWords['reasons'], error: SavedMeasureError): error is ReasonedError => Object.hasOwn(reasons, error)

/** The whole sentence, ending with the problem's code so a visitor can quote it. */
export function savedMeasureProblem(words: SavedWords, error: SavedMeasureError): string {
    const reason = hasOwnReason(words.reasons, error) ? wordsFor(words.reasons, error) : words.otherReason

    return words.cantOpen({ reason, error })
}
