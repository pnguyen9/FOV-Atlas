/**
 * One language's message file, `messages/<language>.json`, read and checked. The file is a flat
 * JSON object: each key is a message's dotted path (`radar.directionNames.up-left`) and its value
 * the message in ICU MessageFormat; a key starting with `@` describes the message or group it
 * names, for whoever words it in another language. Anything off is reported, never repaired.
 * A file is named after a bare language code that the JavaScript runtime has plural rules for;
 * region subtags (pt-BR) are not supported yet.
 */

import { isPlainObject, parseJson } from '../../lib/json.ts'

export interface MessageFile {
    readonly path: string
    readonly language: string
    /** The messages' ICU sources by key, in file order. */
    readonly messages: ReadonlyMap<string, string>
    /** The descriptions by the message key or group path they describe. */
    readonly descriptions: ReadonlyMap<string, string>
}

export type Checked<Value> = { readonly ok: true; readonly value: Value } | { readonly ok: false; readonly problems: readonly string[] }

export const maximumFileLength = 512 * 1024
export const maximumKeyLength = 200
export const maximumMessageLength = 2000

/** What a path may hold, since the generated modules name their source file in a comment. */
const safePath = /^[A-Za-z0-9_./-]{1,200}$/
const languageOfPath = /(?:^|\/)([a-z]{2,3})\.json$/
const codeSegment = /^[a-z][a-zA-Z0-9-]*$/

/** Up to six digits, so no two number keys of a group can read as the same property. */
export const numberSegment = /^(?:0|[1-9][0-9]{0,5})$/
/** Every JSON string in a text, in order; JSON.parse has already checked the text is well formed. */
const jsonString = /"(?:[^"\\]|\\.)*"/g

const isSegment = (segment: string): boolean =>
    numberSegment.test(segment) || (codeSegment.test(segment) && !segment.endsWith('-') && !segment.includes('--'))

/**
 * Why `key` can't name a message or group, or null. An area comes first (a word, never a number),
 * then at least one more segment for a message; codes keep their hyphens.
 */
function keyProblem(key: string, minimumSegments: number): string | null {
    if (key.length > maximumKeyLength) return `is longer than ${String(maximumKeyLength)} characters`
    const segments = key.split('.')

    if (segments.length < minimumSegments) return 'needs an area and a name, such as "navigation.home"'

    if (!segments.every(isSegment) || numberSegment.test(segments[0] ?? '')) {
        return 'must be dotted segments of letters, digits and inner hyphens, starting with a lower-case word'
    }
    return null
}

/** The keys in the order they are written, repeats included: JSON.parse keeps only a repeated key's last value. */
function writtenKeys(text: string): string[] {
    const strings = text.match(jsonString) ?? []

    return strings.filter((_string, stringIndex) => stringIndex % 2 === 0).map((string) => String(JSON.parse(string)))
}

function parsedObject(text: string): Checked<Readonly<Record<string, unknown>>> {
    const parsed = parseJson(text)

    if (parsed === undefined) return { ok: false, problems: ['is not valid JSON'] }

    if (!isPlainObject(parsed)) return { ok: false, problems: ['must hold one JSON object of messages'] }
    return { ok: true, value: parsed }
}

/** Reads the file at `path` (named after its language, such as `messages/en.json`) from its `text`. */
export function readMessageFile(path: string, text: string): Checked<MessageFile> {
    const failed = (problems: readonly string[]): Checked<MessageFile> => ({ ok: false, problems: problems.map((problem) => `${path} ${problem}`) })

    if (!safePath.test(path)) return failed(['must be a path of letters, digits, dots, hyphens, underscores and slashes'])
    const language = languageOfPath.exec(path)?.[1]

    if (language === undefined) return failed(['must be named after a language code, such as en.json'])

    if (Intl.PluralRules.supportedLocalesOf(language).length !== 1) {
        return failed([`names ${language}, a language without plural rules in this JavaScript runtime`])
    }

    if (text.length > maximumFileLength) return failed([`is longer than ${String(maximumFileLength)} characters`])
    const parsed = parsedObject(text)

    if (!parsed.ok) return failed(parsed.problems)

    const problems: string[] = []

    // Keys and values alternate in the text only while every value is a string.
    if (Object.values(parsed.value).every((value) => typeof value === 'string')) {
        const keys = writtenKeys(text)
        const repeated = keys.filter((key, keyIndex) => keys.indexOf(key) !== keyIndex)

        for (const key of new Set(repeated)) problems.push(`has "${key}" more than once`)
    }

    const messages = new Map<string, string>()
    const descriptions = new Map<string, string>()

    for (const [key, value] of Object.entries(parsed.value)) {
        const described = key.startsWith('@') ? key.slice(1) : null
        const problem =
            typeof value !== 'string'
                ? 'must be a string'
                : value.length > maximumMessageLength
                    ? `is longer than ${String(maximumMessageLength)} characters`
                    : described !== null && value.includes('*/')
                        ? 'must not contain "*/"'
                        : keyProblem(described ?? key, described === null ? 2 : 1)

        if (problem !== null) problems.push(`"${key}" ${problem}`)
        else if (described !== null) descriptions.set(described, String(value))
        else messages.set(key, String(value))
    }

    for (const key of messages.keys()) {
        const segments = key.split('.')

        for (let length = 1; length < segments.length; length++) {
            const group = segments.slice(0, length).join('.')

            if (messages.has(group)) problems.push(`"${group}" is both a message and the group of "${key}"`)
        }
    }
    const isGroup = (path: string): boolean => [...messages.keys()].some((key) => key.startsWith(`${path}.`))

    for (const described of descriptions.keys()) {
        if (!messages.has(described) && !isGroup(described)) problems.push(`"@${described}" describes no message or group`)
    }

    return problems.length > 0 ? failed(problems) : { ok: true, value: { path, language, messages, descriptions } }
}
