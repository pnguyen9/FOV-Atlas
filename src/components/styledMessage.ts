/** A message cut around its values, with how a template shows each value. */

import { aroundValues } from '../i18n/sentences.ts'
import { toolNameOf, type Tool } from '../lib/submission.ts'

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

export const bold = (words: string): StyledValue => ({ words, look: { tag: 'b' } })

export const code = (words: string): StyledValue => ({ words, look: { tag: 'code' } })

/** How a link is shown: by default it leads to another site, opened in a new tab, in the text's own weight. */
export interface LinkOptions {
    readonly newTab?: boolean
    readonly inBold?: boolean
}

export const link = (words: string, href: string, { newTab = true, inBold = false }: LinkOptions = {}): StyledValue => ({
    words,
    look: { ...(inBold ? { tag: 'b' } : {}), link: { href, newTab } },
})

/** One value of a styled message, with the message's words just before it. */
export interface StyledRun {
    readonly before: string
    readonly value: string
    readonly look: ValueLook
}

/** A message's words around its values, in the order the message places them, each value with its look. */
export interface StyledMessage {
    readonly runs: readonly StyledRun[]
    readonly after: string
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
    const looks = new Map(entries.map(([name, value]) => [name, value.look]))
    const { runs, after } = aroundValues(message, Object.fromEntries(entries.map(([name, value]) => [name, value.words])) as Record<Name, string>)

    return { runs: runs.map(({ before, name, value }) => ({ before, value, look: looks.get(name) ?? {} })), after }
}

/** A paragraph with no value in it, as a styled message so every paragraph renders the same way. */
export const unstyled = (words: string): StyledMessage => ({ runs: [], after: words })

/** Words shown as a link to `href`, as `options` say. */
export const linkTo = (href: string, options: LinkOptions = {}) => (words: string): StyledValue => link(words, href, options)

/** A measuring tool's name, shown as `styled` makes it, in bold by default. */
export const toolName = (tool: Tool, styled: (words: string) => StyledValue = bold): StyledValue => styled(toolNameOf(tool))

type LeadMessage = (values: { readonly lead: string }) => string
export type ToolMessage = (values: { readonly tool: string }) => string

/** An item whose first words, `lead`, are shown in bold. */
export const withLead = (message: LeadMessage, lead: string): StyledMessage => styledMessage(message, { lead: bold(lead) })

/** A sentence naming a measuring tool, the name shown as `styled` makes it, in bold by default. */
export const naming = (message: ToolMessage, tool: Tool, styled: (words: string) => StyledValue = bold): StyledMessage =>
    styledMessage(message, { tool: toolName(tool, styled) })
