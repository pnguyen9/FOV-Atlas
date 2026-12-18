/**
 * Compiles the message files, one per language, into the TypeScript modules under
 * `src/i18n/generated/`. The source language decides the keys, the parameters and the `Messages`
 * type; every other language must have exactly its keys, with the same parameters. Used by
 * `npm run messages` and by the test that keeps the committed modules in step with the files; the
 * site itself only imports the generated modules.
 */

import { languageModule, sectionModules, typeModule, typeModuleName, type GeneratedModule } from './emitMessages.ts'
import { readMessageFile, type Checked, type MessageFile } from './messageFile.ts'
import { parseMessage, pluralCategoriesOf, type MessagePart, type ParameterKind, type ParsedMessage } from './messageSyntax.ts'

export interface MessageSource {
    /** Such as `messages/en.json`; problems name it. */
    readonly path: string
    readonly text: string
}

export { typeModuleName, type GeneratedModule }

const sameKind = (source: ParameterKind, translated: ParameterKind): boolean =>
    source.kind === translated.kind &&
    (source.kind !== 'choice' || translated.kind !== 'choice' || translated.cases.every((choice) => source.cases.includes(choice)))

/** A select, plural or ordinal part; `selectsIn` keeps the selects. */
type ChoicePart = Extract<MessagePart, { readonly cases: readonly unknown[] }>

/** Every select in `parts`, nested ones included. */
function selectsIn(parts: readonly MessagePart[]): ChoicePart[] {
    return parts.flatMap((part): ChoicePart[] => {
        if (part.kind !== 'select' && part.kind !== 'plural' && part.kind !== 'ordinal') return []
        const nested = [...part.cases.flatMap((choice) => selectsIn(choice.parts)), ...selectsIn(part.other)]

        return part.kind === 'select' ? [part, ...nested] : nested
    })
}

const wordsNothing = (parts: readonly MessagePart[]): boolean => parts.every((part) => part.kind === 'text' && part.text.trim() === '')

/**
 * The source's cases a translated select leaves to an `other` that words nothing: the source's own
 * `other` may be empty because its cases cover every code, so a translation leaving one out would
 * show nothing for it.
 */
function uncoveredCases(select: ChoicePart, sourceKind: ParameterKind | undefined): string[] {
    if (sourceKind?.kind !== 'choice' || !wordsNothing(select.other)) return []
    const covered = new Set(select.cases.map((choice) => choice.key))

    return sourceKind.cases.filter((choice) => !covered.has(choice))
}

const describeKind = (kind: ParameterKind): string => (kind.kind === 'choice'
    ? `a select of ${kind.cases.join(', ')}`
    : kind.kind === 'number' ? 'a number' : 'an argument')

function parsedMessages(file: MessageFile, problems: string[]): Map<string, ParsedMessage> {
    const parsed = new Map<string, ParsedMessage>()
    const categories = pluralCategoriesOf(file.language)

    for (const [key, source] of file.messages) {
        const result = parseMessage(source, categories)

        if (result.ok) parsed.set(key, result.message)
        else problems.push(`${file.path} "${key}" ${result.problem}`)
    }
    return parsed
}

/** Problems with a translation's keys and parameters, measured against the source language's. */
function translationProblems(file: MessageFile, translated: ReadonlyMap<string, ParsedMessage>, source: ReadonlyMap<string, ParsedMessage>): string[] {
    const problems: string[] = []

    if (file.descriptions.size > 0) problems.push(`${file.path} has descriptions; they belong in the source language's file`)

    for (const key of source.keys()) {
        if (!file.messages.has(key)) problems.push(`${file.path} is missing "${key}"`)
    }

    for (const key of file.messages.keys()) {
        if (!source.has(key)) problems.push(`${file.path} has "${key}", which the source language lacks`)
    }

    for (const [key, message] of translated) {
        const expected = source.get(key)?.parameters

        if (expected === undefined) continue
        const names = [...new Set([...expected.keys(), ...message.parameters.keys()])]

        for (const name of names) {
            const sourceKind = expected.get(name)
            const kind = message.parameters.get(name)

            if (sourceKind === undefined) problems.push(`${file.path} "${key}" uses {${name}}, which the source language's message lacks`)
            else if (kind === undefined) problems.push(`${file.path} "${key}" leaves out {${name}}`)
            else if (!sameKind(sourceKind, kind)) {
                problems.push(`${file.path} "${key}" uses {${name}} as ${describeKind(kind)}, not ${describeKind(sourceKind)}`)
            }
        }

        for (const select of selectsIn(message.parts)) {
            const missing = uncoveredCases(select, expected.get(select.name))

            if (missing.length > 0) {
                problems.push(`${file.path} "${key}" leaves out ${missing.join(', ')} of {${select.name}}, which its empty other case would show as nothing`)
            }
        }
    }
    return problems
}

/**
 * The generated modules for `sources`, the file of `sourceLanguage` among them, or every problem
 * found. Each of `pageSections`, a top-level group of the source language, compiles to a module
 * of its own per language.
 */
export function compileMessages(sources: readonly MessageSource[], sourceLanguage: string, pageSections: readonly string[]): Checked<GeneratedModule[]> {
    const problems: string[] = []
    const files: MessageFile[] = []

    for (const { path, text } of sources) {
        const read = readMessageFile(path, text)

        if (read.ok) files.push(read.value)
        else problems.push(...read.problems)
    }
    const languages = files.map((file) => file.language)
    const repeated = languages.find((language, languageIndex) => languages.indexOf(language) !== languageIndex)

    if (repeated !== undefined) problems.push(`There are two message files for ${repeated}`)
    const sourceFile = files.find((file) => file.language === sourceLanguage)

    if (sourceFile === undefined) {
        if (problems.length === 0) problems.push(`There is no message file for the source language, ${sourceLanguage}`)
        return { ok: false, problems }
    }

    const source = parsedMessages(sourceFile, problems)
    const groups = new Set([...source.keys()].flatMap((key) => (key.includes('.') ? key.split('.').slice(0, 1) : [])))

    for (const section of pageSections) {
        if (!groups.has(section)) problems.push(`${sourceFile.path} has no group "${section}" for a page to load`)
    }
    const sectionsInFileOrder = [...groups].filter((group) => pageSections.includes(group))
    const modules: GeneratedModule[] = [
        { fileName: typeModuleName, content: typeModule(sourceFile.path, source, sourceFile.descriptions, sectionsInFileOrder) },
    ]

    for (const file of files) {
        const translated = file === sourceFile ? source : parsedMessages(file, problems)

        if (file !== sourceFile) problems.push(...translationProblems(file, translated, source))
        const ordered = new Map([...source.keys()].flatMap((key) => {
            const message = translated.get(key)

            return message === undefined ? [] : [[key, message] as const]
        }))

        modules.push(
            { fileName: `${file.language}.ts`, content: languageModule(file.path, file.language, ordered, pageSections) },
            ...sectionModules(file.path, file.language, ordered, pageSections),
        )
    }
    return problems.length > 0 ? { ok: false, problems } : { ok: true, value: modules }
}
