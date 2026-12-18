import { describe, expect, it } from 'vitest'
import { pageSections, sectionsLoadedByPages, sectionsOf, type PageWithSections } from '../../src/i18n/pageSections'
import { filesLoadedBy, sourceOf } from './sourceImports'

/**
 * The page sections load with the pages that list them (src/i18n/pageSections.ts), so code that
 * reads one must load only with such a page. Code reads a section as a property of the messages
 * object, which every module names `messages` (`messages.<section>`, or `useMessages().<section>`
 * straight from the injection), or takes the messages object as a `Pick<Messages, ...>` and reads
 * the sections it picks. A parameter typed `Messages['<section>']` reads nothing itself: its
 * caller read the section to pass it.
 */

const propertyRead = /(?:\bmessages|useMessages\(\))\??\.(\w+)/g
const pickedSections = /Pick<Messages,([^>]+)>/g

/** Every top-level section `source` reads, page sections or not. */
const sectionsReadIn = (source: string): string[] => [
    ...[...source.matchAll(propertyRead)].map(([, section = '']) => section),
    ...[...source.matchAll(pickedSections)].flatMap(([, union = '']) => [...union.matchAll(/'(\w+)'/g)].map(([, section = '']) => section)),
]

/** The page sections the code of `files` reads, sorted. */
function pageSectionsReadBy(files: ReadonlySet<string>): string[] {
    const read = [...files].flatMap((file) => sectionsReadIn(sourceOf(file)))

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

    it('finds a section read through a picked messages object', () => {
        expect(sectionsReadIn("const title = messages.compare.title\nfunction rows(words: Pick<Messages, 'radar' | 'measureList'>)"))
            .toEqual(['compare', 'radar', 'measureList'])
    })

    it.each(pagesLoadedWhenOpened)('are exactly those the $page page reads', ({ page, file }) => {
        expect(pageSectionsReadBy(filesLoadedBy(file))).toEqual([...sectionsOf(page)].sort())
    })
})
