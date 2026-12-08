/** The form's problems, as `measureDraft.ts` reports them, in the visitor's words. */

import { wordsFor, type AddMeasureMessages } from '../../i18n/messages.ts'
import { isShownValuesProblem, type SetupField, type SetupProblem, type TextProblem, type ValuesProblem } from '../../lib/measureDraft.ts'

/** Nothing while the field is simply not filled in yet. */
export function valuesProblemWords(words: AddMeasureMessages, problem: ValuesProblem): string | null {
  return isShownValuesProblem(problem) ? wordsFor(words.values, problem) : null
}

export function headsetNameProblemWords(words: AddMeasureMessages, problem: TextProblem | null): string | null {
  if (problem === null) return null
  return problem.kind === 'too-long' ? words.headsetName.tooLong(problem.maximumLength) : words.headsetName.notPlainText
}

function setupProblemWords(words: AddMeasureMessages, problem: SetupProblem): string {
  switch (problem.kind) {
    case 'too-long':
      return words.setup.tooLong(problem.maximumLength)
    case 'heading-line':
      return words.setup.headingLine
    case 'not-plain-text':
      return words.setup.notPlainText
    case 'ipd-out-of-range':
      return words.setup.ipdOutOfRange(problem.minimum, problem.maximum)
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
