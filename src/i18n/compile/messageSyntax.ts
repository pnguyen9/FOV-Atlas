/**
 * One message's ICU MessageFormat source, parsed by `@messageformat/parser` and narrowed to what
 * the compiled messages support: text, named arguments, `plural`, `selectordinal` and `select`
 * with an `other` case, `#` for a plural's number, and `{count, number}` for a count. Both number
 * forms are formatted with `Intl.NumberFormat` for the language, while a plain `{name}` argument
 * is `String(value)`, so callers pass figures already formatted wherever the formatting matters,
 * such as degrees. Other formatted arguments (`{when, date}`, `{count, number, ::currency}`) are
 * refused: the site formats those values in code and passes the words.
 */

import { parse, type Content, type FunctionArg, type Octothorpe, type PlainArg, type PluralCategory, type Select } from '@messageformat/parser'

export interface MessageCase {
    /** A select's value, a plural category such as `one`, or an exact plural number such as `=0`. */
    readonly key: string
    readonly parts: readonly MessagePart[]
}

export type MessagePart =
    | { readonly kind: 'text'; readonly text: string }
    | { readonly kind: 'argument'; readonly name: string }
    /** `#`, the number of the plural around it, or `{name, number}`. */
    | { readonly kind: 'number'; readonly name: string }
    | {
        readonly kind: 'select' | 'plural' | 'ordinal'
        readonly name: string
        readonly cases: readonly MessageCase[]
        readonly other: readonly MessagePart[]
    }

/**
 * What a message's caller passes for a parameter: words or a figure for a plain argument, a number
 * for a plural or a `{name, number}`, or one of a select's cases.
 */
export type ParameterKind = { readonly kind: 'value' } | { readonly kind: 'number' } | { readonly kind: 'choice'; readonly cases: readonly string[] }

export interface ParsedMessage {
    readonly parts: readonly MessagePart[]
    /** In the order the message first uses them. */
    readonly parameters: ReadonlyMap<string, ParameterKind>
}

export type Parsed = { readonly ok: true; readonly message: ParsedMessage } | { readonly ok: false; readonly problem: string }

type Token = Content | PlainArg | FunctionArg | Select | Octothorpe

/** Long enough to read as a word, and safe as a property name in the compiled code. */
const parameterName = /^[a-z][a-zA-Z0-9]+$/
const selectKey = /^[a-z0-9][a-zA-Z0-9-]*$/
const exactKey = /^=(?:0|[1-9][0-9]*)$/
/** An HTML or XML tag: messages are plain text, and pages add any markup in their templates. */
const markup = /<\/?[A-Za-z]/
const controlCharacter = /[\u0000-\u0009\u000b-\u001f\u007f]/

class SyntaxProblem extends Error {}

function merged(name: string, known: ParameterKind | undefined, used: ParameterKind): ParameterKind {
    if (known === undefined || known.kind === 'value') return used

    if (used.kind === 'value') return known

    if (known.kind === 'choice' && used.kind === 'choice') return { kind: 'choice', cases: [...new Set([...known.cases, ...used.cases])] }

    if (known.kind === used.kind) return known
    throw new SyntaxProblem(`uses {${name}} both as a number and as a select`)
}

/** The plural categories a language's messages may name, for numbers and for ordinals. */
export interface PluralCategories {
    readonly cardinal: readonly PluralCategory[]
    readonly ordinal: readonly PluralCategory[]
}

export function pluralCategoriesOf(language: string): PluralCategories {
    const categoriesOf = (type: Intl.PluralRuleType): PluralCategory[] => new Intl.PluralRules(language, { type }).resolvedOptions().pluralCategories

    return { cardinal: categoriesOf('cardinal'), ordinal: categoriesOf('ordinal') }
}

/** Parses `source`, a message in the language whose `categories` are given, or says why it can't be compiled. */
export function parseMessage(source: string, categories: PluralCategories): Parsed {
    const parameters = new Map<string, ParameterKind>()
    const use = (name: string, kind: ParameterKind): void => {
        if (!parameterName.test(name)) throw new SyntaxProblem(`names a parameter {${name}}: use a word of letters and digits, starting lower-case`)
        parameters.set(name, merged(name, parameters.get(name), kind))
    }

    const partsOf = (tokens: readonly Token[], plural: string | null): MessagePart[] => tokens.map((token) => partOf(token, plural))

    const partOf = (token: Token, plural: string | null): MessagePart => {
        switch (token.type) {
            case 'content':
                if (markup.test(token.value)) throw new SyntaxProblem('holds markup; messages are plain text')

                if (controlCharacter.test(token.value)) throw new SyntaxProblem('holds a control character; only line breaks are allowed')
                return { kind: 'text', text: token.value }
            case 'argument':
                use(token.arg, { kind: 'value' })
                return { kind: 'argument', name: token.arg }
            case 'octothorpe':
                // The strict parser reads # as a number only directly inside a plural.
                return { kind: 'number', name: plural ?? '' }
            case 'function':
                if (token.key === 'number' && token.param === undefined) {
                    use(token.arg, { kind: 'number' })
                    return { kind: 'number', name: token.arg }
                }
                throw new SyntaxProblem(`formats {${token.arg}} as ${token.key}; format it in code and pass the words`)
            case 'select':
            case 'plural':
            case 'selectordinal':
                return choiceOf(token)
        }
    }

    const choiceOf = (token: Select): MessagePart => {
        const name = token.arg

        if (token.pluralOffset !== undefined) throw new SyntaxProblem(`offsets {${name}}, which is not supported`)
        const keys = token.cases.map((messageCase) => messageCase.key)
        const repeated = keys.find((key, keyIndex) => keys.indexOf(key) !== keyIndex)

        if (repeated !== undefined) throw new SyntaxProblem(`has the case ${repeated} of {${name}} twice`)
        const other = token.cases.find((messageCase) => messageCase.key === 'other')

        if (other === undefined) throw new SyntaxProblem(`needs an "other" case for {${name}}`)
        const chosen = token.cases.filter((messageCase) => messageCase !== other)
        const isSelect = token.type === 'select'

        for (const { key } of chosen) {
            if (isSelect ? !selectKey.test(key) : key.startsWith('=') && !exactKey.test(key)) {
                throw new SyntaxProblem(`has a case "${key}" for {${name}} that is not supported`)
            }
        }
        use(name, isSelect ? { kind: 'choice', cases: chosen.map(({ key }) => key) } : { kind: 'number' })
        const inner = isSelect ? null : name

        return {
            kind: isSelect ? 'select' : token.type === 'plural' ? 'plural' : 'ordinal',
            name,
            cases: chosen.map(({ key, tokens }) => ({ key, parts: partsOf(tokens, inner) })),
            other: partsOf(other.tokens, inner),
        }
    }

    try {
        const tokens = parse(source, {
            strict: true,
            cardinal: [...categories.cardinal],
            ordinal: [...categories.ordinal],
        })

        return { ok: true, message: { parts: partsOf(tokens, null), parameters } }
    } catch (error) {
        if (error instanceof SyntaxProblem) return { ok: false, problem: error.message }
        // The parser's own errors say what it expected and where.
        return { ok: false, problem: `is not valid ICU MessageFormat: ${error instanceof Error ? error.message : String(error)}` }
    }
}
