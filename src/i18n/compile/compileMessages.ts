/**
 * Compiles the message files, one per language, into the TypeScript modules under
 * `src/i18n/generated/`. The source language decides the keys, the parameters and the `Messages`
 * type; every other language must have exactly its keys, with the same parameters. Used by
 * `npm run messages` and by the test that keeps the committed modules in step with the files; the
 * site itself only imports the generated modules.
 */

import { languageModule, typeModule } from './emitMessages.ts'
import { readMessageFile, type Checked, type MessageFile } from './messageFile.ts'
import { parseMessage, type ParameterKind, type ParsedMessage } from './messageSyntax.ts'

export interface MessageSource {
  /** Such as `messages/en.json`; problems name it. */
  readonly path: string
  readonly text: string
}

export interface GeneratedModule {
  /** The file name inside the generated directory, such as `en.ts`. */
  readonly fileName: string
  readonly content: string
}

export const typeModuleName = 'messageTypes.ts'

const sameKind = (source: ParameterKind, translated: ParameterKind): boolean =>
  source.kind === translated.kind &&
  (source.kind !== 'choice' || translated.kind !== 'choice' || translated.cases.every((choice) => source.cases.includes(choice)))

const describeKind = (kind: ParameterKind): string => (kind.kind === 'choice' ? `a select of ${kind.cases.join(', ')}` : kind.kind === 'number' ? 'a plural' : 'an argument')

function parsedMessages(file: MessageFile, problems: string[]): Map<string, ParsedMessage> {
  const parsed = new Map<string, ParsedMessage>()
  for (const [key, source] of file.messages) {
    const result = parseMessage(source, file.language)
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
      else if (!sameKind(sourceKind, kind)) problems.push(`${file.path} "${key}" uses {${name}} as ${describeKind(kind)}, not ${describeKind(sourceKind)}`)
    }
  }
  return problems
}

/** The generated modules for `sources`, the file of `sourceLanguage` among them, or every problem found. */
export function compileMessages(sources: readonly MessageSource[], sourceLanguage: string): Checked<GeneratedModule[]> {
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
  const modules: GeneratedModule[] = [{ fileName: typeModuleName, content: typeModule(sourceFile.path, source, sourceFile.descriptions) }]
  for (const file of files) {
    const translated = file === sourceFile ? source : parsedMessages(file, problems)
    if (file !== sourceFile) problems.push(...translationProblems(file, translated, source))
    const ordered = new Map([...source.keys()].flatMap((key) => {
      const message = translated.get(key)
      return message === undefined ? [] : [[key, message] as const]
    }))
    modules.push({ fileName: `${file.language}.ts`, content: languageModule(file.path, file.language, ordered) })
  }
  return problems.length > 0 ? { ok: false, problems } : { ok: true, value: modules }
}
