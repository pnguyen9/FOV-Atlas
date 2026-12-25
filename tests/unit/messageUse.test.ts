import { describe, expect, it } from 'vitest'
import { readMessageSources } from '../../scripts/messageFiles'
import { readMessageFile } from '../../src/i18n/compile/messageFile'
import { sourceFiles, sourceOf } from './sourceImports'

/** Every word written in the code that reads the messages, the generated modules left out. */
const writtenWords = new Set(
    sourceFiles('src')
        .filter((file) => !file.includes('i18n/generated'))
        .flatMap((file) => sourceOf(file).match(/[\w-]+/g) ?? []),
)

const messageKeys = readMessageSources(process.cwd()).flatMap(({ path, text }) => {
    const file = readMessageFile(path, text)

    return file.ok ? [...file.value.messages.keys()] : []
})

describe('the messages', () => {
    // A key indexed by a code is written as that code; `messages.test.ts` checks those groups hold no other key.
    it('are all read: every part of a key is written somewhere in src', () => {
        expect(messageKeys.length).toBeGreaterThan(0)
        expect(messageKeys.filter((key) => !key.split('.').every((part) => writtenWords.has(part)))).toEqual([])
    })
})
