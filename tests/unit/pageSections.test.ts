import { describe, expect, it } from 'vitest'
import { pageSections, sectionsLoadedByPages, sectionsOf, type PageWithSections } from '../../src/i18n/pageSections'
import { messages } from './allMessages'
import { importsOf, sourceOf } from './sourceImports'

/**
 * The page sections load with the pages that list them (src/i18n/pageSections.ts), so code that
 * reads one must load only with such a page. Every module names the messages object `messages`, so
 * a read is `messages.<section>`, or `useMessages().<section>` straight from the injection.
 */

const sectionRead = /(?:\bmessages|useMessages\(\))\??\.(\w+)/g
const sectionNames = new Set(Object.keys(messages))

/** Every file `entry` loads, following `import()` too unless `staticOnly`. */
function filesLoadedBy(entry: string, { staticOnly = false } = {}): Set<string> {
    const loaded = new Set<string>()
    const pending = [entry]

    for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
        if (loaded.has(file) || file.includes('i18n/generated')) continue
        loaded.add(file)
        pending.push(...importsOf(file, { staticOnly }))
    }
    return loaded
}

/** The page sections the code of `files` reads, sorted. */
function pageSectionsReadBy(files: ReadonlySet<string>): string[] {
    const read = [...files].flatMap((file) => [...sourceOf(file).matchAll(sectionRead)].map(([, section = '']) => section))

    return [...new Set(read)].filter((section) => sectionNames.has(section) && sectionsLoadedByPages.includes(section)).sort()
}

/** Each page App.vue loads when first opened, with the file it imports. */
const pagesLoadedWhenOpened = [...sourceOf('src/App.vue').matchAll(/loadedWhenOpened\('([\w-]+)', \(\) => import\('\.\/([^']+)'\)\)/g)]
    .map(([, page = '', file = '']) => ({ page: page as PageWithSections, file: `src/${file}` }))

describe('page sections', () => {
    it('are read by no code that loads with the site', () => {
        expect(pageSectionsReadBy(filesLoadedBy('src/main.ts', { staticOnly: true }))).toEqual([])
    })

    it('are listed for exactly the pages App.vue loads when first opened', () => {
        expect(pagesLoadedWhenOpened.map(({ page }) => page).sort()).toEqual(Object.keys(pageSections).sort())
    })

    it.each(pagesLoadedWhenOpened)('are exactly those the $page page reads', ({ page, file }) => {
        expect(pageSectionsReadBy(filesLoadedBy(file))).toEqual([...sectionsOf(page)].sort())
    })
})
