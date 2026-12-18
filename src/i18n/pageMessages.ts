/**
 * The visitor's messages, assembled from those that load with the site and the page sections
 * (`pageSections.ts`), each loaded when the first page that reads it opens. Pages read every
 * section through the one `Messages` object `useMessages()` gives; the app root waits for a page's
 * sections before showing the page.
 */

import type { Messages, PageSection, PageSectionLoaders, SharedMessages } from './generated/messageTypes.ts'
import { sectionsOf, type PageWithSections } from './pageSections.ts'

export interface PageMessages {
    /** Every section; reading a page section before a page that lists it has loaded it throws. */
    readonly messages: Messages
    /** Loads the sections `page` reads that have not loaded yet. */
    readonly loadFor: (page: PageWithSections) => Promise<void>
}

export function createPageMessages(shared: SharedMessages, loaders: PageSectionLoaders): PageMessages {
    const loaderOf = new Map<string, () => Promise<unknown>>(Object.entries(loaders))
    const loaded = new Map<string, unknown>()
    const loading = new Map<string, Promise<void>>()
    const sectionGetters = Object.fromEntries([...loaderOf.keys()].map((section) => [section, {
        enumerable: true,
        get: () => {
            if (!loaded.has(section)) throw new Error(`The "${section}" messages load with the pages that list them in pageSections`)
            return loaded.get(section)
        },
    }]))
    // Every page section is defined just above, as a getter, so the object holds all of Messages.
    const messages = Object.defineProperties({ ...shared }, sectionGetters) as Messages

    /**
     * Starts loading `section` unless it has started already; a page opened twice in a row waits on
     * the same load. A load that fails is forgotten, so opening the page again tries once more.
     */
    function load(section: PageSection): Promise<void> {
        const loader = loaderOf.get(section)

        if (loader === undefined) throw new Error(`No loader for the "${section}" messages: run npm run messages`)
        const started = loading.get(section) ?? loader().then(
            (words) => {
                loaded.set(section, words)
            },
            (error: unknown) => {
                loading.delete(section)
                throw error
            },
        )

        loading.set(section, started)
        return started
    }

    return {
        messages,
        loadFor: async (page) => {
            await Promise.all(sectionsOf(page).map(load))
        },
    }
}
