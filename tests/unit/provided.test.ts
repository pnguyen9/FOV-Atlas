import { describe, expect, it } from 'vitest'
import { messages } from '../../src/i18n/generated/en'
import { useMessages } from '../../src/i18n/useMessages'
import { emptyIndex } from '../../src/lib/storeSchema'
import { useCompareState } from '../../src/state/compareState'
import { useContributorState } from '../../src/state/contributorState'
import { useDataSource } from '../../src/state/dataSource'
import { useLocalMeasures } from '../../src/state/localMeasures'
import { measureBrowserKey, useMeasureBrowser } from '../../src/state/measureBrowser'
import { pageBrowserKey, usePageBrowser } from '../../src/state/pageBrowser'
import { navigateKey, useNavigate } from '../../src/state/route'
import { serveSite } from './serveSite'
import { freshVisitState, providedMeasureBrowser, providedPageBrowser, runInVisit, type VisitState } from './visitState'

/** Each composable reading what the app root provides, what it names in its error, and what it should give back. */
const provided: readonly (readonly [string, () => unknown, string, (visit: VisitState) => unknown])[] = [
    ['useCompareState', useCompareState, 'compare state', (visit) => visit.compareState],
    ['useContributorState', useContributorState, 'contributor state', (visit) => visit.contributorState],
    ['useLocalMeasures', useLocalMeasures, 'local measures', (visit) => visit.localMeasures],
    ['useNavigate', useNavigate, 'navigate', (visit) => Reflect.get(visit.provide, navigateKey)],
    ['useMessages', useMessages, 'messages', () => messages],
    ['usePageBrowser', usePageBrowser, 'page browser', (visit) => Reflect.get(visit.provide, pageBrowserKey)],
    ['useMeasureBrowser', useMeasureBrowser, 'measure browser', (visit) => Reflect.get(visit.provide, measureBrowserKey)],
    ['useDataSource', () => useDataSource().loadIndex(), 'published files', () => Promise.resolve({ ok: true, value: emptyIndex() })],
]

/** A visit that provides everything the app root does. */
function fullVisit(): VisitState {
    const visit = freshVisitState(serveSite().publishedFiles)

    return { ...visit, provide: { ...visit.provide, ...providedPageBrowser(), ...providedMeasureBrowser() } }
}

describe('runInVisit', () => {
    it('gives back a composable’s result, undefined included', () => {
        const { result, scope } = runInVisit(fullVisit(), () => undefined)

        expect(result).toBeUndefined()
        scope.stop()
    })
})

describe('what the app root provides', () => {
    it.each(provided)('%s reads it', async (_name, use, _what, expected) => {
        const visit = fullVisit()
        const { result, scope } = runInVisit(visit, use)

        expect(await result).toEqual(await expected(visit))
        scope.stop()
    })

    it.each(provided)('%s throws when nothing provides it', (_name, use, what) => {
        expect(() => runInVisit({ ...fullVisit(), provide: {} }, use)).toThrow(`No ${what} provided`)
    })
})
