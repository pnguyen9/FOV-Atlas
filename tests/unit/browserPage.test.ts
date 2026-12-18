// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { browserPage, type PageWindow } from '../../src/platform/browserPage'

/** A window with `clipboard`, whose object URLs are watched (jsdom has none) and whose keys `press` presses. */
function fakeWindow(clipboard?: PageWindow['navigator']['clipboard']) {
    const keyListeners = new Set<(event: KeyboardEvent) => void>()

    return {
        location: { href: 'https://example.org/FOV-Atlas/#submit' },
        navigator: clipboard === undefined ? {} : { clipboard },
        URL: { createObjectURL: vi.fn<(blob: Blob) => string>(() => 'blob:file'), revokeObjectURL: vi.fn<(url: string) => void>() },
        addEventListener: (_type: 'keydown', listener: (event: KeyboardEvent) => void) => keyListeners.add(listener),
        removeEventListener: (_type: 'keydown', listener: (event: KeyboardEvent) => void) => keyListeners.delete(listener),
        scrollTo: vi.fn<(left: number, top: number) => void>(),
        press: (key: string) => {
            for (const listener of keyListeners) listener(new KeyboardEvent('keydown', { key }))
        },
    }
}

describe('browserPage', () => {
    it("reads the page's address from the window", () => {
        expect(browserPage(window).pageUrl()).toBe(window.location.href)
        expect(browserPage(fakeWindow()).pageUrl()).toBe('https://example.org/FOV-Atlas/#submit')
    })

    it('copies to the clipboard, failing as it does', async () => {
        const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve())

        await browserPage(fakeWindow({ writeText })).copyText('measure')
        expect(writeText).toHaveBeenCalledWith('measure')
        const refused = browserPage(fakeWindow({ writeText: () => Promise.reject(new Error('denied')) }))

        await expect(refused.copyText('measure')).rejects.toThrow('denied')
    })

    it('fails to copy on a page without a clipboard', async () => {
        await expect(browserPage(fakeWindow()).copyText('measure')).rejects.toThrow('no clipboard')
    })

    it('serves text as a file until released', async () => {
        const currentWindow = fakeWindow()
        const page = browserPage(currentWindow)

        expect(page.fileUrlOf('{}', 'application/json')).toBe('blob:file')
        const blob = currentWindow.URL.createObjectURL.mock.calls[0]?.[0]

        expect(blob?.type).toBe('application/json')
        expect(await blob?.text()).toBe('{}')
        page.releaseFileUrl('blob:file')
        expect(currentWindow.URL.revokeObjectURL).toHaveBeenCalledWith('blob:file')
    })

    it('hears key presses until told to stop', () => {
        const currentWindow = fakeWindow()
        const keys: string[] = []
        const stop = browserPage(currentWindow).onKeyDown((event) => keys.push(event.key))

        currentWindow.press('Escape')
        stop()
        currentWindow.press('a')
        expect(keys).toEqual(['Escape'])
    })
    it('scrolls the page to its top', () => {
        const currentWindow = fakeWindow()

        browserPage(currentWindow).scrollToTop()
        expect(currentWindow.scrollTo).toHaveBeenCalledWith(0, 0)
    })
})
