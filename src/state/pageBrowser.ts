/**
 * What the pages reach in the browser besides the address bar and the measure: the page's own
 * address, the clipboard, addresses for files to download, and the keys pressed anywhere on the
 * page. The app root binds them to the browser once, so the pages can be tested with a fake one.
 */

import { inject, type InjectionKey } from 'vue'

export interface PageBrowser {
  /** The full address of the page open now, the base of a link back to the site. */
  readonly pageUrl: () => string
  /** Rejects when the browser refuses: an insecure page, a denied permission, no clipboard at all. */
  readonly copyText: (text: string) => Promise<void>
  /** An address the browser serves `text` at as a file of `mediaType`, kept until released. */
  readonly fileUrlOf: (text: string, mediaType: string) => string
  readonly releaseFileUrl: (url: string) => void
  /** Calls `listener` for each key pressed while the page has focus, wherever it is, until the returned function is called. */
  readonly onKeyDown: (listener: (event: KeyboardEvent) => void) => () => void
}

export const pageBrowserKey: InjectionKey<PageBrowser> = Symbol('page browser')

export function usePageBrowser(): PageBrowser {
  const browser = inject(pageBrowserKey)
  if (browser === undefined) throw new Error('No page browser was provided: the app root provides it under `pageBrowserKey`')
  return browser
}
