import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { shallowRef, type EffectScope } from 'vue'
import { loadOlder, loadUntilListed, openMeasureList, type MeasureList } from '../../src/pages/measures/measureList'
import { slotsByIssue, useMeasurePicks, type MeasurePicksControls } from '../../src/pages/measures/useMeasurePicks'
import type { DataIndex } from '../../src/lib/storeSchema'
import type { SeriesPick } from '../../src/state/compareState'
import { serveSite, type ServedSite } from './serveSite'
import { siteFiles, vrhpBeyond } from './siteFixtures'
import { freshVisitState, runInVisit, type VisitState } from './visitState'

const beyond = 'bigscreen-beyond-2'

let site: ServedSite
let visit: VisitState
let dataIndex: DataIndex
let scopes: EffectScope[] = []

beforeEach(async () => {
    site = serveSite(siteFiles())
    visit = freshVisitState(site.publishedFiles)
    const index = await site.dataSource.loadIndex()

    if (!index.ok) throw new Error('the test index did not load')
    dataIndex = index.value
})

afterEach(() => {
    for (const scope of scopes) scope.stop()
    scopes = []
})

const listOf = (headset = beyond): MeasureList =>
    openMeasureList({ dataSource: site.dataSource, dataIndex, tool: 'vrhp', headset, localEntriesOf: visit.localMeasures.localEntriesOf })

interface Started {
    readonly controls: MeasurePicksControls
    readonly lists: { value: ReadonlyMap<string, MeasureList> }
    readonly picks: { value: ReadonlyMap<string, readonly SeriesPick[]> }
    readonly highest: { value: number | undefined }
}

/** The picks of each headset kept in a map, as a page would keep them, each tick in colour 2. */
function startPicks(opened: readonly MeasureList[]): Started {
    const lists = shallowRef<ReadonlyMap<string, MeasureList>>(new Map(opened.map((list) => [list.headset, list])))
    const picks = shallowRef<ReadonlyMap<string, readonly SeriesPick[]>>(new Map())
    const highest = shallowRef<number | undefined>(3)
    const setPicks = (headset: string, kept: SeriesPick[]): void => {
        picks.value = new Map([...picks.value, [headset, kept]])
    }
    const { result, scope } = runInVisit(visit, () =>
        useMeasurePicks({
            lists: () => lists.value,
            highestOf: () => highest.value,
            picks: {
                get: (headset) => picks.value.get(headset),
                set: setPicks,
                tickAlone: (headset, issue) => {
                    setPicks(headset, [{ key: String(issue), slot: 2 }])
                },
            },
        }),)

    scopes.push(scope)
    return { controls: result, lists, picks, highest }
}

const pickedIssues = (picks: { value: ReadonlyMap<string, readonly SeriesPick[]> }, headset = beyond): string[] | undefined =>
    picks.value.get(headset)?.map((pick) => pick.key)

describe('useMeasurePicks', () => {
    it('shows each open list’s measures the filters let through', async () => {
        const list = listOf()

        await loadUntilListed(list, [3])
        const { controls } = startPicks([list])

        expect(controls.shownEntries.value.get(beyond)?.map((listed) => listed.issue)).toEqual([12, 5, 3])
        visit.compareState.filters.eyeDepth = ['deep-set']
        expect(controls.shownEntries.value.get(beyond)?.map((listed) => listed.issue)).toEqual([5])
        expect(controls.isShown(list, 5)).toBe(true)
        expect(controls.isShown(list, 3)).toBe(false)
    })

    it('ticks a measure alone once older pages list it', async () => {
        const list = listOf()
        const { controls, picks } = startPicks([list])

        expect(await controls.tickAlone(list, 3)).toBe(true)
        expect(pickedIssues(picks)).toEqual(['3'])
        expect(list.nextPage).toBe(-1)
    })

    it('ticks nothing that is never listed, or that the filters hide', async () => {
        const list = listOf()
        const { controls, picks } = startPicks([list])

        expect(await controls.tickAlone(list, 99)).toBe(false)
        visit.compareState.filters.eyeDepth = ['deep-set']
        expect(await controls.tickAlone(list, 3)).toBe(false)
        expect(picks.value.size).toBe(0)
    })

    it('drops the tick of a list replaced while its pages load', async () => {
        let answer = (): void => {}
        const answered = new Promise<void>((resolve) => {
            answer = resolve
        })

        site.holdBack = () => answered
        const stale = listOf()
        const { controls, lists, picks } = startPicks([stale])
        const ticking = controls.tickAlone(stale, 12)
        const replacing = listOf()

        lists.value = new Map([[beyond, replacing]])
        expect(controls.isOpen(stale)).toBe(false)
        answer()
        expect(await ticking).toBe(false)
        expect(picks.value.size).toBe(0)
    })

    it('ticks the highest the filters let through, when there is one and no page is loading', async () => {
        const list = listOf()
        const { controls, picks, highest } = startPicks([list])
        const loading = loadOlder(list)

        expect(controls.canTickHighest(list)).toBe(false)
        await loading
        expect(controls.canTickHighest(list)).toBe(true)
        await controls.tickHighest(list)
        expect(pickedIssues(picks)).toEqual(['3'])
        highest.value = undefined
        expect(controls.canTickHighest(list)).toBe(false)
        await controls.tickHighest(list)
        expect(pickedIssues(picks)).toEqual(['3'])
    })

    it('unticks the measures the filters hide, the visitor’s own included', async () => {
        const own = visit.localMeasures.addLocalMeasure(vrhpBeyond)
        const list = listOf()

        await loadUntilListed(list, [3])
        const { picks } = startPicks([list])

        picks.value = new Map([[beyond, [own, 5, 3].map((issue, offset) => ({ key: String(issue), slot: 2 + offset }))]])
        visit.compareState.filters.eyeDepth = ['deep-set']
        await flushPromises()
        expect(pickedIssues(picks)).toEqual(['5'])
    })

    it('keeps the tick of a published measure on a page not loaded yet', async () => {
        const list = listOf()

        await loadOlder(list)
        const { picks } = startPicks([list])

        picks.value = new Map([[beyond, [12, 3].map((issue, offset) => ({ key: String(issue), slot: 2 + offset }))]])
        visit.compareState.filters.eyeDepth = ['almost-flush']
        await flushPromises()
        expect(pickedIssues(picks)).toEqual(['12', '3'])
    })
})

describe('slotsByIssue', () => {
    it('gives each ticked measure’s series colour by its issue', () => {
        expect(slotsByIssue([{ key: '12', slot: 2 }, { key: '-1', slot: 3 }])).toEqual(new Map([[12, 2], [-1, 3]]))
        expect(slotsByIssue([])).toEqual(new Map())
    })
})
