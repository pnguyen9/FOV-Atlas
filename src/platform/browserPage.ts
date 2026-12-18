/** The page's address and hash, the clipboard, file addresses, key presses and scrolling of a browser window, for the pages' `PageBrowser`. */

/** The parts of the browser's window this module uses. */
export interface PageWindow {
    readonly location: { readonly href: string; hash: string }
    /** Absent outside a secure page. */
    readonly navigator: { readonly clipboard?: { writeText(text: string): Promise<void> } }
    readonly URL: { createObjectURL(blob: Blob): string; revokeObjectURL(url: string): void }
    addEventListener(type: 'keydown', listener: (event: KeyboardEvent) => void): void
    addEventListener(type: 'hashchange', listener: () => void): void
    removeEventListener(type: 'keydown', listener: (event: KeyboardEvent) => void): void
    removeEventListener(type: 'hashchange', listener: () => void): void
    scrollTo(left: number, top: number): void
}

export function browserPage(currentWindow: PageWindow) {
    return {
        pageUrl: (): string => currentWindow.location.href,
        hash: (): string => currentWindow.location.hash,
        setHash: (hash: string): void => {
            currentWindow.location.hash = hash
        },
        onHashChange: (listener: () => void): (() => void) => {
            currentWindow.addEventListener('hashchange', listener)
            return () => {
                currentWindow.removeEventListener('hashchange', listener)
            }
        },
        copyText: async (text: string): Promise<void> => {
            const { clipboard } = currentWindow.navigator

            if (clipboard === undefined) throw new Error('This page has no clipboard')
            await clipboard.writeText(text)
        },
        fileUrlOf: (text: string, mediaType: string): string => currentWindow.URL.createObjectURL(new Blob([text], { type: mediaType })),
        releaseFileUrl: (url: string): void => {
            currentWindow.URL.revokeObjectURL(url)
        },
        onKeyDown: (listener: (event: KeyboardEvent) => void): (() => void) => {
            currentWindow.addEventListener('keydown', listener)
            return () => {
                currentWindow.removeEventListener('keydown', listener)
            }
        },
        scrollToTop: (): void => {
            currentWindow.scrollTo(0, 0)
        },
    }
}
