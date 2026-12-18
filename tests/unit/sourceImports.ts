import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'

// Every path read here is found by walking this repository's own src folder.
/* eslint-disable security/detect-non-literal-fs-filename */
export const sourceFiles = (folder: string): string[] =>
    readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
        const path = join(folder, entry.name)

        if (entry.isDirectory()) return sourceFiles(path)
        return /\.(?:ts|vue)$/.test(entry.name) ? [path] : []
    })

const staticImport = /from\s*'(\.[^']*)'/g
const anyImport = /(?:from|import\()\s*'(\.[^']*)'/g

export const sourceOf = (file: string): string => readFileSync(file, 'utf8')

/** The files `file` imports by relative path; with `staticOnly`, leaving out `import()`. */
export function importsOf(file: string, { staticOnly = false } = {}): string[] {
    return [...sourceOf(file).matchAll(staticOnly ? staticImport : anyImport)].flatMap(([, specifier = '']) => {
        const target = normalize(join(dirname(file), specifier))
        const resolved = [target, `${target}.ts`, `${target}.vue`].find((candidate) => statSync(candidate, { throwIfNoEntry: false })?.isFile() === true)

        return resolved === undefined ? [] : [resolved]
    })
}
/* eslint-enable security/detect-non-literal-fs-filename */
