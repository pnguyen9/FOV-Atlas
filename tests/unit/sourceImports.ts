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

const sources = new Map<string, string>()

/** The text of `file`, read once per test file. */
export function sourceOf(file: string): string {
    const source = sources.get(file) ?? readFileSync(file, 'utf8')

    sources.set(file, source)
    return source
}

/** The files `file` imports by relative path; with `staticOnly`, leaving out `import()`. */
export function importsOf(file: string, { staticOnly = false } = {}): string[] {
    return [...sourceOf(file).matchAll(staticOnly ? staticImport : anyImport)].flatMap(([, specifier = '']) => {
        const target = normalize(join(dirname(file), specifier))
        const resolved = [target, `${target}.ts`, `${target}.vue`].find((candidate) => statSync(candidate, { throwIfNoEntry: false })?.isFile() === true)

        return resolved === undefined ? [] : [resolved]
    })
}
/* eslint-enable security/detect-non-literal-fs-filename */

/** Every file `entry` loads outside the generated messages, following `import()` too unless `staticOnly`. */
export function filesLoadedBy(entry: string, { staticOnly = false } = {}): Set<string> {
    const loaded = new Set<string>()
    const pending = [entry]

    for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
        if (loaded.has(file) || file.includes('i18n/generated')) continue
        loaded.add(file)
        pending.push(...importsOf(file, { staticOnly }))
    }
    return loaded
}
