/** The visitor's messages, chosen once in `main.ts` and provided to every page and component. */

import { inject, type InjectionKey } from 'vue'
import type { Messages } from './messages.ts'

export const messagesKey: InjectionKey<Messages> = Symbol('messages')

export function useMessages(): Messages {
  const messages = inject(messagesKey)
  if (messages === undefined) throw new Error('No messages were provided: the app root provides them under `messagesKey`')
  return messages
}
