/** A message cut around its values, with how a template shows each value. */

import { aroundValues, type AroundValues } from '../i18n/sentences.ts'

/** A link a value is shown as; one to another site opens in a new tab. */
export interface ValueLink {
    readonly href: string
    readonly newTab: boolean
}

/** How one value of a cut message is shown: in bold or as code, and as a link. */
export interface ValueLook {
    readonly tag?: 'b' | 'code'
    readonly link?: ValueLink
}

/** A value's words and how they are shown. */
export interface StyledValue {
    readonly words: string
    readonly look: ValueLook
}

/** A message cut by `aroundValues`, with the look of each value by its parameter name. */
export interface StyledMessage {
    readonly message: AroundValues
    readonly looks: ReadonlyMap<string, ValueLook>
}

/**
 * Cuts `message` around `values` and keeps each value's look. The message must hold each value
 * exactly once, which `sentences.test.ts` checks for every message cut here.
 */
export function styledMessage<Name extends string>(
    message: (values: Readonly<Record<Name, string>>) => string,
    values: Readonly<Record<Name, StyledValue>>,
): StyledMessage {
    const entries = Object.entries<StyledValue>(values)

    return {
        message: aroundValues(message, Object.fromEntries(entries.map(([name, value]) => [name, value.words])) as Record<Name, string>),
        looks: new Map(entries.map(([name, value]) => [name, value.look])),
    }
}
