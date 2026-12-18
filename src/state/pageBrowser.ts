/**
 * What the pages reach in the browser besides the measure: the page's own address and its hash,
 * the clipboard, addresses for files to download, the keys pressed anywhere on the page, and its
 * scrolling. The app root binds them to the browser once, so the pages can be tested with a fake one.
 */

import type { InjectionKey } from 'vue'
import { injectProvided } from './provided.ts'
import type { HashSource } from './route.ts'

export interface PageBrowser extends HashSource {
    /** The full address of the page open now, the base of a link back to the site. */
    readonly pageUrl: () => string
    /** Rejects when the browser refuses: an insecure page, a denied permission, no clipboard at all. */
    readonly copyText: (text: string) => Promise<void>
    /** An address the browser serves `text` at as a file of `mediaType`, kept until released. */
    readonly fileUrlOf: (text: string, mediaType: string) => string
    readonly releaseFileUrl: (url: string) => void
    /** Calls `listener` for each key pressed while the page has focus, wherever it is, until the returned function is called. */
    readonly onKeyDown: (listener: (event: KeyboardEvent) => void) => () => void
    /** Scrolls the page back to its top left corner. */
    readonly scrollToTop: () => void
}

export const pageBrowserKey: InjectionKey<PageBrowser> = Symbol('page browser')

export function usePageBrowser(): PageBrowser {
    return injectProvided(pageBrowserKey, 'page browser')
}
