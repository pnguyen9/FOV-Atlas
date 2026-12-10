/** The form's problems, as `measureDraft.ts` reports them, in the visitor's words. */

import { wordsFor, type AddMeasureMessages } from '../../i18n/messages.ts'
import type { IssueError } from '../../lib/issueForm.ts'
import {
    isShownValuesProblem,
    type HeadsetNameProblem,
    type IssueProblem,
    type SetupField,
    type SetupProblem,
    type ValuesProblem,
} from '../../lib/measureDraft.ts'

/** Nothing while the field is simply not filled in yet. */
export function valuesProblemWords(words: AddMeasureMessages, problem: ValuesProblem): string | null {
    return isShownValuesProblem(problem) ? wordsFor(words.values, problem) : null
}

export function headsetNameProblemWords(words: AddMeasureMessages, problem: HeadsetNameProblem | null): string | null {
    switch (problem?.kind) {
        case undefined:
            return null
        case 'too-long':
            return words.headsetName.tooLong({ maximumLength: problem.maximumLength })
        case 'not-plain-text':
            return words.headsetName.notPlainText
    }
}

function setupProblemWords(words: AddMeasureMessages, problem: SetupProblem): string {
    switch (problem.kind) {
        case 'too-long':
            return words.setup.tooLong({ maximumLength: problem.maximumLength })
        case 'heading-line':
            return words.setup.headingLine
        case 'not-plain-text':
            return words.setup.notPlainText
        case 'ipd-out-of-range':
            return words.setup.ipdOutOfRange({ minimum: problem.minimum, maximum: problem.maximum })
    }
}

export function setupProblemsWords(
    words: AddMeasureMessages,
    problems: Partial<Record<SetupField, SetupProblem>>,
): Partial<Record<SetupField, string>> {
    return Object.fromEntries(
        Object.entries(problems).map(([field, problem]) => [field, setupProblemWords(words, problem)]),
    )
}

/** The review step's reason for offering no issue; a check the measure fails is named by its code. */
export function issueProblemWords(words: AddMeasureMessages, problem: IssueProblem): string {
    switch (problem) {
        case 'incomplete':
            return words.review.incomplete
        case 'url-too-long':
            return words.review.urlTooLong
        default: {
            const failedCheck: IssueError = problem

            return words.review.failsChecks({ error: failedCheck })
        }
    }
}
