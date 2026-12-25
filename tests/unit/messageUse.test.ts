import { describe, expect, it } from 'vitest'
import { readMessageSources, sourceLanguage } from '../../scripts/messageFiles'
import { sourceFiles, sourceOf } from './sourceImports'

/** Every word written in the code that reads the messages, the generated modules left out. */
const writtenWords = new Set(
    sourceFiles('src')
        .filter((file) => !file.includes('i18n/generated'))
        .flatMap((file) => sourceOf(file).match(/[\w-]+/g) ?? []),
)

const sourceFile = readMessageSources(process.cwd()).find(({ path }) => path.endsWith(`/${sourceLanguage}.json`))
const messageKeys = Object.keys(JSON.parse(sourceFile?.text ?? '{}') as Record<string, unknown>).filter((key) => !key.startsWith('@'))

describe('the messages', () => {
    // A key indexed by a code is written as that code; `messages.test.ts` checks those groups hold no other key.
    it('are all read: every part of a key is written somewhere in src', () => {
        expect(messageKeys.length).toBeGreaterThan(0)
        expect(messageKeys.filter((key) => !key.split('.').every((part) => writtenWords.has(part)))).toEqual([])
    })
})
