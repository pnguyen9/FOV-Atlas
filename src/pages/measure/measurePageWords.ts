/** The Measure page's sentences that put some of their words in bold, cut around those words. */

import type { MeasureMessages } from '../../i18n/messages.ts'
import { styledMessage, type StyledMessage, type StyledValue } from '../../components/styledMessage.ts'
import { aroundValue, type AroundValue } from '../../i18n/sentences.ts'
import type { AnswerMode } from '../../lib/answerTargets.ts'

/** The steps of a measure whose button and target names are shown in bold. */
interface HowItGoes {
    readonly choose: AroundValue
    readonly putOn: StyledMessage
    readonly answer: StyledMessage
}

export function howItGoesWords(words: MeasureMessages): HowItGoes {
    const bold = (value: string): StyledValue => ({ words: value, look: { tag: 'b' } })
    const answerModeLabels = { head: bold(words.answerModes.head.label), controller: bold(words.answerModes.controller.label) }

    return {
        choose: aroundValue((button) => words.howItGoes.choose({ button })),
        putOn: styledMessage(words.howItGoes.putOn, { start: bold(words.howItGoes.startTarget), ...answerModeLabels }),
        answer: styledMessage(words.howItGoes.answer, { yes: bold(words.howItGoes.yes), no: bold(words.howItGoes.no), ...answerModeLabels }),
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
