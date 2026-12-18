/** The Measure page's sentences that put some of their words in bold, cut around those words. */

import type { MeasureMessages } from '../../i18n/messages.ts'
import { bold, link, styledMessage, type StyledMessage, type StyledValue } from '../../components/styledMessage.ts'
import { aroundValue, type AroundValue } from '../../i18n/sentences.ts'
import type { AnswerMode } from '../../lib/answerTargets.ts'
import { githubSignupUrl } from '../externalSites.ts'

/** The steps of a measure whose button and target names are shown in bold. */
interface HowItGoes {
    readonly choose: StyledMessage
    readonly putOn: StyledMessage
    readonly answer: StyledMessage
}

export function howItGoesWords(words: MeasureMessages): HowItGoes {
    const inBold = (value: string): StyledValue => ({ words: value, look: bold })
    const answerModeLabels = { head: inBold(words.answerModes.head.label), controller: inBold(words.answerModes.controller.label) }

    return {
        choose: styledMessage(words.howItGoes.choose, { button: inBold(words.start.button) }),
        putOn: styledMessage(words.howItGoes.putOn, { start: inBold(words.howItGoes.startTarget), ...answerModeLabels }),
        answer: styledMessage(words.howItGoes.answer, { yes: inBold(words.howItGoes.yes), no: inBold(words.howItGoes.no), ...answerModeLabels }),
    }
}

/** The sentence asking to create a GitHub account before finishing, its link opening in a new tab. */
export function createAccountWords(words: MeasureMessages): StyledMessage {
    return styledMessage(words.finish.createAccount, { link: { words: words.finish.createAccountLink, look: link(githubSignupUrl) } })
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
