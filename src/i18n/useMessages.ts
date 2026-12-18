/** The visitor's messages, chosen once in `main.ts` and provided to every page and component. */

import { inject, type InjectionKey } from 'vue'
import type { Messages } from './messages.ts'
import type { PageMessages } from './pageMessages.ts'

export const messagesKey: InjectionKey<Messages> = Symbol('messages')

/** Loads the message sections a page reads, for the app root to wait on before showing the page. */
export const loadPageMessagesKey: InjectionKey<PageMessages['loadFor']> = Symbol('loadPageMessages')

/** What the app root provided under `key`; `what` names it in the error when nothing was. */
function provided<Value>(key: InjectionKey<Value>, what: string): Value {
    const value = inject(key)

    if (value === undefined) throw new Error(`No ${what} provided: the app root provides it`)
    return value
}

export const useMessages = (): Messages => provided(messagesKey, 'messages')

export const useLoadPageMessages = (): PageMessages['loadFor'] => provided(loadPageMessagesKey, 'message loader')
