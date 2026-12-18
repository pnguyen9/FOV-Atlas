/** The visitor's messages, chosen once in `main.ts` and provided to every page and component. */

import { inject, type InjectionKey } from 'vue'
import type { Messages } from './messages.ts'
import type { PageMessages } from './pageMessages.ts'

export const messagesKey: InjectionKey<Messages> = Symbol('messages')

/** Loads the message sections a page reads, for the app root to wait on before showing the page. */
export const loadPageMessagesKey: InjectionKey<PageMessages['loadFor']> = Symbol('loadPageMessages')

export function useMessages(): Messages {
    const messages = inject(messagesKey)

    if (messages === undefined) throw new Error('No messages provided: the app root provides it')
    return messages
}

export function useLoadPageMessages(): PageMessages['loadFor'] {
    const loadFor = inject(loadPageMessagesKey)

    if (loadFor === undefined) throw new Error('No message loader provided: the app root provides it')
    return loadFor
}
