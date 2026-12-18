import { describe, expect, it } from 'vitest'
import { pageSections, sectionsLoadedByPages, sectionsOf, type PageWithSections } from '../../src/i18n/pageSections'
import { filesLoadedBy, sourceOf } from './sourceImports'

/**
 * The page sections load with the pages that list them (src/i18n/pageSections.ts), so code that
 * reads one must load only with such a page. Every module names the messages object `messages`, so
 * a read is `messages.<section>`, or `useMessages().<section>` straight from the injection.
 */

const sectionRead = /(?:\bmessages|useMessages\(\))\??\.(\w+)/g

/** The page sections the code of `files` reads, sorted. */
function pageSectionsReadBy(files: ReadonlySet<string>): string[] {
    const read = [...files].flatMap((file) => [...sourceOf(file).matchAll(sectionRead)].map(([, section = '']) => section))

    return [...new Set(read)].filter((section) => sectionsLoadedByPages.includes(section)).sort()
}

/** Each page that loads when first opened, with the file it imports. */
const pagesLoadedWhenOpened = [...sourceOf('src/pages/pagesOpenedLater.ts').matchAll(/^\s*(\w+): \(\) => import\('\.\/([^']+)'\),$/gm)]
    .map(([, page = '', file = '']) => ({ page: page as PageWithSections, file: `src/pages/${file}` }))

describe('page sections', () => {
    it('are read by no code that loads with the site', () => {
        expect(pageSectionsReadBy(filesLoadedBy('src/main.ts', { staticOnly: true }))).toEqual([])
    })

    it('are listed for exactly the pages that load when first opened', () => {
        expect(pagesLoadedWhenOpened.map(({ page }) => page).sort()).toEqual(Object.keys(pageSections).sort())
    })

    it.each(pagesLoadedWhenOpened)('are exactly those the $page page reads', ({ page, file }) => {
        expect(pageSectionsReadBy(filesLoadedBy(file))).toEqual([...sectionsOf(page)].sort())
    })
})
