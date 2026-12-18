/**
 * Where the message files and the modules compiled from them live, and their reading and writing;
 * shared by `npm run messages` and the test that checks the committed modules are up to date.
 */

import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import type { MessageSource } from '../src/i18n/compile/compileMessages.ts'
import type { GeneratedModule } from '../src/i18n/compile/emitMessages.ts'

/** The language whose file sets the keys, the parameters and the `Messages` type. */
export const sourceLanguage = 'en'
const messagesDirectory = 'messages'
const generatedDirectory = 'src/i18n/generated'

/** Orders modules by file name, code unit by code unit, the order `readGeneratedModules` returns. */
export const byFileName = (first: GeneratedModule, second: GeneratedModule): number =>
    first.fileName < second.fileName ? -1 : first.fileName > second.fileName ? 1 : 0

/*
 * The paths are the two fixed directories below the repository root and the names listed in them.
 */
/* eslint-disable security/detect-non-literal-fs-filename */
export function readMessageSources(root: string): MessageSource[] {
    return readdirSync(join(root, messagesDirectory))
        .filter((name) => name.endsWith('.json'))
        .sort()
        .map((name) => {
            const path = `${messagesDirectory}/${name}`

            return { path, text: readFileSync(join(root, path), 'utf8') }
        })
}

/** The generated files' paths inside `directory`, those in a language's folder included. */
const generatedFileNames = (directory: string): string[] =>
    readdirSync(directory, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(directory, join(entry.parentPath, entry.name)).split(sep).join('/'))

export function readGeneratedModules(root: string): GeneratedModule[] {
    const directory = join(root, generatedDirectory)

    return generatedFileNames(directory)
        .map((fileName) => ({ fileName, content: readFileSync(join(directory, fileName), 'utf8') }))
        .sort(byFileName)
}

/** Writes `modules` as the whole generated directory, removing any module no message file makes any more. */
export function writeGeneratedModules(root: string, modules: readonly GeneratedModule[]): void {
    const directory = join(root, generatedDirectory)
    const written = new Set(modules.map((module) => module.fileName))

    for (const fileName of generatedFileNames(directory)) {
        if (!written.has(fileName)) rmSync(join(directory, fileName))
    }

    for (const { fileName, content } of modules) {
        mkdirSync(dirname(join(directory, fileName)), { recursive: true })
        writeFileSync(join(directory, fileName), content)
    }
}
/* eslint-enable security/detect-non-literal-fs-filename */
