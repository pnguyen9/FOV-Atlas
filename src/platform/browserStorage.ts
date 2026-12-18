/**
 * The browser's local storage, in a module of its own so the app root can bind it without loading
 * any of the code that reads or writes it.
 */

/** The part of the browser's window this module uses. */
export interface StorageWindow {
    readonly localStorage: Storage
}

/** The storage of this browser, or null when even asking for it is refused (private windows, blocked site data). */
export function browserStorage(currentWindow: StorageWindow): Storage | null {
    try {
        return currentWindow.localStorage
    } catch {
        return null
    }
}
