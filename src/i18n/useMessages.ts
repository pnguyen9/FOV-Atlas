/** The visitor's messages, provided once by the app root to every page and component. */

import { inject, provide, type InjectionKey } from 'vue'
import type { Messages } from './messages.ts'

export const messagesKey: InjectionKey<Messages> = Symbol('messages')

/** Shares `messages` with every component below the caller's. */
export function provideMessages(messages: Messages): void {
  provide(messagesKey, messages)
}

export function useMessages(): Messages {
  const messages = inject(messagesKey)
  if (messages === undefined) throw new Error('No messages were provided: the app root provides them with `provideMessages`')
  return messages
}
