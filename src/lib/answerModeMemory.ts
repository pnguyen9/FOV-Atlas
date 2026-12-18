/**
 * The answer mode last chosen in this browser, so a returning wearer finds it picked. Storage can
 * be missing or refuse access (private windows, blocked site data); the measure then simply
 * starts with head pointing and remembers nothing.
 */

import { answerModes, type AnswerMode } from './answerTargets.ts'
import { oneOf } from './json.ts'

export const answerModeKey = 'fov-atlas.answer-mode'
const defaultAnswerMode: AnswerMode = 'head'

/** Where the answer mode is kept: the browser's local storage, or a stand-in for it in tests. */
export type AnswerModeStorage = Pick<Storage, 'getItem' | 'setItem'>

export function rememberedAnswerMode(storage: AnswerModeStorage | null): AnswerMode {
    try {
        const stored = storage?.getItem(answerModeKey)

        return oneOf(answerModes)(stored) ? stored : defaultAnswerMode
    } catch {
        return defaultAnswerMode
    }
}

export function rememberAnswerMode(storage: AnswerModeStorage | null, mode: AnswerMode): void {
    try {
        storage?.setItem(answerModeKey, mode)
    } catch {
        // Nothing remembered: the next visit starts with the default again.
    }
}
