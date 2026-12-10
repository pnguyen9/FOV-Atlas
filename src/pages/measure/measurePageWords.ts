/** The Measure page's sentences that put some of their words in bold, cut around those words. */

import type { MeasureMessages } from '../../i18n/messages.ts'
import { aroundValue, aroundValues, type AroundValue, type AroundValues } from '../../i18n/sentences.ts'
import type { AnswerMode } from '../../lib/answerTargets.ts'

/** The steps of a measure whose button and target names are shown in bold. */
interface HowItGoes {
    readonly choose: AroundValue
    readonly putOn: AroundValues
    readonly answer: AroundValues
}

export function howItGoesWords(words: MeasureMessages): HowItGoes {
    const answerModeLabels = { head: words.answerModes.head.label, controller: words.answerModes.controller.label }

    return {
        choose: aroundValue((button) => words.howItGoes.choose({ button })),
        putOn: aroundValues(words.howItGoes.putOn, { start: words.howItGoes.startTarget, ...answerModeLabels }),
        answer: aroundValues(words.howItGoes.answer, { yes: words.howItGoes.yes, no: words.howItGoes.no, ...answerModeLabels }),
    }
}

/** An answer mode to choose: its name, shown in bold, and the words of the choice around it. */
interface AnswerModeChoice extends AroundValue {
    readonly label: string
}

function choiceOf(words: MeasureMessages, { label, how }: MeasureMessages['answerModes'][AnswerMode]): AnswerModeChoice {
    return { label, ...aroundValue((value) => words.start.answerModeChoice({ label: value, how })) }
}

export function answerModeChoicesWords(words: MeasureMessages): Readonly<Record<AnswerMode, AnswerModeChoice>> {
    return { head: choiceOf(words, words.answerModes.head), controller: choiceOf(words, words.answerModes.controller) }
}
