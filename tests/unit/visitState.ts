import { onTestFinished } from 'vitest'
import { createApp, effectScope, type App, type EffectScope } from 'vue'
import { loadPageMessagesKey, messagesKey } from '../../src/i18n/useMessages'
import type { Route } from '../../src/lib/hashRoute'
import type { PublishedFiles } from '../../src/lib/publishedFiles'
import { compareStateKey, createCompareState, type CompareState } from '../../src/state/compareState'
import { contributorStateKey, createContributorState, type ContributorChoices } from '../../src/state/contributorState'
import { createLocalMeasures, localMeasuresKey, type LocalMeasures } from '../../src/state/localMeasures'
import { measureBrowserKey, type MeasureBrowser } from '../../src/state/measureBrowser'
import { pageBrowserKey, type PageBrowser } from '../../src/state/pageBrowser'
import { navigateKey, type HashSource, type Navigate } from '../../src/state/route'
import { messages, pageMessages } from './allMessages'
import { providedFiles } from './serveSite'

/** The messages `main.ts` provides to the app, for `mount`'s `global.provide`. */
export const providedMessages: Record<symbol, unknown> = { [messagesKey as symbol]: messages, [loadPageMessagesKey as symbol]: pageMessages.loadFor }

/** The state the app root provides, fresh for one test. */
export interface VisitState {
    readonly compareState: CompareState
    readonly contributorState: ContributorChoices
    readonly localMeasures: LocalMeasures
    /** Each route the pages navigated to, oldest first; the address bar itself stays put. */
    readonly navigated: Route[]
    /** For `mount`'s `global.provide`. */
    readonly provide: Record<symbol, unknown>
}

/** With `publishedFiles`, from `serveSite`, the pages read the site's data from them. */
export function freshVisitState(publishedFiles?: PublishedFiles): VisitState {
    const compareState = createCompareState()
    const contributorState = createContributorState()
    const localMeasures = createLocalMeasures(compareState)
    const navigated: Route[] = []
    const navigate: Navigate = (route) => {
        navigated.push(route)
    }

    return {
        compareState,
        contributorState,
        localMeasures,
        navigated,
        provide: {
            [compareStateKey as symbol]: compareState,
            [contributorStateKey as symbol]: contributorState,
            [localMeasuresKey as symbol]: localMeasures,
            [navigateKey as symbol]: navigate,
            ...providedMessages,
            ...(publishedFiles === undefined ? {} : providedFiles(publishedFiles)),
        },
    }
}

/** A composable's result, and the scope it runs in, for a test that ends it early. */
interface RunInVisit<Result> {
    readonly result: Result
    readonly scope: EffectScope
}

/** Provides to `app` what `provide` holds, a record made for `mount`'s `global.provide`. */
export function provideAll(app: App, provide: Record<symbol, unknown>): void {
    for (const key of Object.getOwnPropertySymbols(provide)) app.provide(key, Reflect.get(provide, key))
}

/**
 * Runs a composable with the visit's state provided, as the app root provides it, without mounting a
 * page. Its scope stops when the test finishes.
 */
export function runInVisit<Result>(visit: VisitState, composable: () => Result): RunInVisit<Result> {
    const app = createApp({})

    provideAll(app, visit.provide)
    const scope = effectScope()
    const ran = app.runWithContext(() => scope.run(() => ({ result: composable() })))

    onTestFinished(() => {
        scope.stop()
    })

    if (ran === undefined) throw new Error('the scope did not run')
    return { result: ran.result, scope }
}

/**
 * What the Measure page reaches in the browser, for `mount`'s `global.provide`: by default a
 * browser without WebXR that can't draw in a headset and refuses its storage.
 */
export const providedMeasureBrowser = (browser: Partial<MeasureBrowser> = {}): Record<symbol, unknown> => ({
    [measureBrowserKey as symbol]: {
        xr: () => Promise.resolve(undefined),
        environmentOn: () => Promise.resolve(null),
        answerModeStorage: () => null,
        ...browser,
    } satisfies MeasureBrowser,
})

/** An address bar showing `hash`, which tells its listeners when `setHash` changes it, as a browser does. */
export function fakeAddressBar(hash = ''): HashSource & { readonly listenerCount: () => number } {
    let current = hash
    const listeners = new Set<() => void>()

    return {
        hash: () => current,
        setHash: (next) => {
            if (next === current) return
            current = next

            for (const listener of [...listeners]) listener()
        },
        onHashChange: (listener) => {
            listeners.add(listener)
            return () => listeners.delete(listener)
        },
        listenerCount: () => listeners.size,
    }
}

/**
 * What the pages reach in the browser, for `mount`'s `global.provide`: by default a page at
 * `https://example.org/FOV-Atlas/#submit` whose clipboard takes any text, whose files are all at
 * `blob:measure`, where no key is ever pressed, and whose address bar `fakeAddressBar` keeps.
 */
export const providedPageBrowser = (browser: Partial<PageBrowser> = {}): Record<symbol, unknown> => ({
    [pageBrowserKey as symbol]: {
        pageUrl: () => 'https://example.org/FOV-Atlas/#submit',
        copyText: () => Promise.resolve(),
        fileUrlOf: () => 'blob:measure',
        releaseFileUrl: () => undefined,
        onKeyDown: () => () => undefined,
        scrollToTop: () => undefined,
        ...fakeAddressBar(),
        ...browser,
    } satisfies PageBrowser,
})

/** `visit` with what `provide` holds provided too, such as `providedPageBrowser()`. */
export const withProvided = (visit: VisitState, provide: Record<symbol, unknown>): VisitState => ({
    ...visit,
    provide: { ...visit.provide, ...provide },
})

/** A keyboard the test presses by hand, for the page browser's `onKeyDown`. */
export interface FakeKeyboard {
    readonly onKeyDown: PageBrowser['onKeyDown']
    /** The page-wide key listeners held now. */
    readonly listeners: ReadonlySet<(event: KeyboardEvent) => void>
    /** Tells every listener held now that `key` went down. */
    readonly press: (key: string) => void
}

export function fakeKeyboard(): FakeKeyboard {
    const listeners = new Set<(event: KeyboardEvent) => void>()

    return {
        onKeyDown: (listener) => {
            listeners.add(listener)
            return () => listeners.delete(listener)
        },
        listeners,
        press: (key) => {
            for (const listener of listeners) listener({ key } as KeyboardEvent)
        },
    }
}
