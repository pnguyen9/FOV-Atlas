/** Reads what the app root provides to every component, failing loudly when a caller runs outside it. */

import { inject, type InjectionKey } from 'vue'

/** The value under `key`; `what` names it in the error thrown when nothing provides it. */
export function injectProvided<Value>(key: InjectionKey<Value>, what: string): Value {
    const value = inject(key)

    if (value === undefined) throw new Error(`No ${what} provided: the app root provides it`)
    return value
}
