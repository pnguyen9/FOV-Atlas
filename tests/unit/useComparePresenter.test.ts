import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { ref, shallowRef, type EffectScope } from 'vue'
import { useComparePresenter, type ComparePresenter } from '../../src/pages/compare/useComparePresenter'
import type { CompareView } from '../../src/lib/hashRoute'
import type { Loaded } from '../../src/lib/publishedFiles'
import type { DataIndex } from '../../src/lib/storeSchema'
import { serveSite, type ServedSite } from './serveSite'
import { siteFiles, vrhpBeyond } from './siteFixtures'
import { freshVisitState, runInVisit, type VisitState } from './visitState'

let site: ServedSite
let visit: VisitState
let scopes: EffectScope[] = []

beforeEach(() => {
    site = serveSite(siteFiles())
    visit = freshVisitState(site.publishedFiles)
})

afterEach(() => {
    for (const scope of scopes) scope.stop()
    scopes = []
})

function runWithVisit<Result>(composable: () => Result): Result {
    const { result, scope } = runInVisit(visit, composable)

    scopes.push(scope)
    return result
}

async function loadedIndex(): Promise<Loaded<DataIndex>> {
    const index = await site.dataSource.loadIndex()

    site.requested.length = 0
    return index
}

interface Started {
    readonly presenter: ComparePresenter
    readonly view: { value: CompareView }
}

async function startPresenter(initialView: CompareView = 'table'): Promise<Started> {
    const index = shallowRef<Loaded<DataIndex> | null>(await loadedIndex())
    const view = ref<CompareView>(initialView)
    const presenter = runWithVisit(() => useComparePresenter({ index, view: () => view.value }))

    await flushPromises()
    return { presenter, view }
}

const rowNames = (presenter: ComparePresenter): string[] => presenter.rows.value.map((row) => row.name)

describe('useComparePresenter', () => {
    it('is not ready until the chosen tool’s figures arrive', async () => {
        const { presenter } = await startPresenter()

        expect(presenter.publishedAnything.value).toBe(true)
        expect(presenter.showsResults.value).toBe(true)
        expect(presenter.ready.value).toBe(false)
        expect(presenter.filterCounts.value).toBeNull()
        visit.compareState.chooseTool('vrhp')
        expect(presenter.ready.value).toBe(false)
        await flushPromises()
        expect(presenter.ready.value).toBe(true)
        expect(rowNames(presenter)).toEqual(['Bigscreen Beyond 2', 'Valve Index', 'HTC Vive'])
        expect(presenter.rows.value.find((row) => row.headset === 'htc-vive')?.figures).toBeNull()
        expect(presenter.rows.value.find((row) => row.headset === 'bigscreen-beyond-2')?.averaged?.headset).toBe('bigscreen-beyond-2')
        expect(presenter.filterCounts.value).toEqual({ matching: 4, total: 4, toolName: 'VR Headset Picker' })
    })

    it('drops the figures of a tool left while they load', async () => {
        const { presenter } = await startPresenter()
        let answerLeftTool = (): void => {}
        const leftToolAnswered = new Promise<void>((resolve) => {
            answerLeftTool = resolve
        })

        site.holdBack = (path) => (path.startsWith('data/aggregates/vrhp/') ? leftToolAnswered : Promise.resolve())
        visit.compareState.chooseTool('vrhp')
        await flushPromises()
        visit.compareState.chooseTool('wimfov')
        await flushPromises()
        expect(presenter.ready.value).toBe(true)
        expect(rowNames(presenter)).toEqual(['Bigscreen Beyond 2'])
        answerLeftTool()
        await flushPromises()
        expect(rowNames(presenter)).toEqual(['Bigscreen Beyond 2'])
        expect(presenter.rows.value[0]?.averaged).toBeNull()
        expect(site.requested).toContain('data/aggregates/vrhp/valve-index.json')
        expect(site.requested).toContain('data/rendered/bigscreen-beyond-2.json')
    })

    it('loads the chosen tool once the index arrives', async () => {
        const index = shallowRef<Loaded<DataIndex> | null>(null)
        const presenter = runWithVisit(() => useComparePresenter({ index, view: () => 'table' }))

        visit.compareState.chooseTool('vrhp')
        await flushPromises()
        expect(presenter.ready.value).toBe(false)
        expect(site.requested).toEqual([])
        index.value = await loadedIndex()
        await flushPromises()
        expect(presenter.ready.value).toBe(true)
        expect(rowNames(presenter)).toEqual(['Bigscreen Beyond 2', 'Valve Index', 'HTC Vive'])
    })

    it('waits for an index it can use', async () => {
        const presenter = runWithVisit(() => useComparePresenter({ index: shallowRef({ ok: false, error: 'invalid' }), view: () => 'table' }))

        visit.compareState.chooseTool('vrhp')
        await flushPromises()
        expect(presenter.ready.value).toBe(false)
        expect(site.requested).toEqual([])
    })

    it('shows nothing published while the index is loading', () => {
        const presenter = runWithVisit(() => useComparePresenter({ index: shallowRef(null), view: () => 'table' }))

        expect(presenter.publishedAnything.value).toBe(false)
        expect(presenter.showsResults.value).toBe(false)
    })

    it('gives a headset with only the visitor’s own measures a row, until they are removed', async () => {
        const { presenter } = await startPresenter()
        const issue = visit.localMeasures.addLocalMeasure({ ...vrhpBeyond, headset: 'meta-quest-2' })

        visit.localMeasures.compareLocalMeasure(issue)
        await flushPromises()
        expect(rowNames(presenter)).toContain('Meta Quest 2')
        expect(presenter.rows.value.find((row) => row.headset === 'meta-quest-2')).toMatchObject({ figures: { count: 0 }, total: 0 })
        expect(presenter.measureRows.value.map((row) => [row.headset, row.issue])).toEqual([['meta-quest-2', issue]])
        expect(presenter.radarSeries.value.map((series) => [series.label, series.dashed])).toEqual([
            ['Meta Quest 2 · no matching measure', undefined],
            ['Meta Quest 2 · you', true],
        ])
        visit.localMeasures.removeLocalMeasure(issue)
        await flushPromises()
        expect(rowNames(presenter)).not.toContain('Meta Quest 2')
        expect(presenter.measureRows.value).toEqual([])
    })

    it('ticks the highest measure of a headset ticked with nothing chosen', async () => {
        const { presenter } = await startPresenter()

        visit.compareState.chooseTool('vrhp')
        await flushPromises()
        visit.compareState.pickHeadset('valve-index')
        await flushPromises()
        expect(presenter.measureRows.value.map((row) => row.issue)).toEqual([4])
        expect(presenter.pickedNames.value).toBe('Valve Index')
        expect(presenter.radarSeries.value.map((series) => series.label)).toEqual(['Valve Index · mean (n=1)', 'Valve Index · widest measure'])
        expect(presenter.radarSeries.value.map((series) => series.seeText)).toEqual(['the mean on the Valve Index', 'the widest measure on the Valve Index'])
    })

    it('picks the two leading headsets when the radar opens with nothing ticked', async () => {
        const { presenter, view } = await startPresenter()

        visit.compareState.chooseTool('vrhp')
        await flushPromises()
        expect(visit.compareState.picks).toEqual([])
        view.value = 'radar'
        await flushPromises()
        expect(visit.compareState.picks.map((pick) => pick.key)).toEqual(['valve-index', 'bigscreen-beyond-2'])
        expect(presenter.headsetChoices.value.map((choice) => [choice.name, choice.slot])).toEqual([
            ['Bigscreen Beyond 2', 2],
            ['HTC Vive', undefined],
            ['Valve Index', 1],
        ])
        expect(presenter.full.value).toBe(false)
    })

    it('picks the leading headsets once a tool loads on the radar', async () => {
        await startPresenter('radar')
        visit.compareState.chooseTool('wimfov')
        await flushPromises()
        expect(visit.compareState.picks.map((pick) => pick.key)).toEqual(['bigscreen-beyond-2'])
    })

    it('opens the first ticked headset’s tab until another is chosen', async () => {
        const { presenter } = await startPresenter()

        visit.compareState.chooseTool('vrhp')
        await flushPromises()
        expect(presenter.openTab.value).toBeNull()
        expect(presenter.tabList.value).toBeUndefined()
        expect(presenter.openSlots.value.size).toBe(0)
        expect(presenter.openFull.value).toBe(false)
        visit.compareState.pickHeadset('bigscreen-beyond-2')
        visit.compareState.pickHeadset('valve-index')
        await flushPromises()
        expect(presenter.tabOptions.value).toEqual([
            { value: 'bigscreen-beyond-2', label: 'Bigscreen Beyond 2' },
            { value: 'valve-index', label: 'Valve Index' },
        ])
        expect(presenter.openTab.value).toBe('bigscreen-beyond-2')
        presenter.chooseTab('valve-index')
        expect(presenter.openTab.value).toBe('valve-index')
        expect(presenter.tabList.value?.headset).toBe('valve-index')
        expect([...presenter.openSlots.value]).toEqual([[4, 2]])
        expect(presenter.shownEntries.value.get('valve-index')?.map((listed) => listed.issue)).toEqual([4])
        presenter.toggleTabMeasure(4)
        expect(visit.compareState.measures.get('valve-index')).toEqual([])
        visit.compareState.toggleHeadset('valve-index')
        expect(presenter.openTab.value).toBe('bigscreen-beyond-2')
    })

    it('toggles nothing while no tab is open', async () => {
        const { presenter } = await startPresenter()

        presenter.toggleTabMeasure(4)
        expect(visit.compareState.measures.size).toBe(0)
    })

    it('ticks the highest of the open tab on request', async () => {
        const { presenter } = await startPresenter()

        visit.compareState.chooseTool('vrhp')
        await flushPromises()
        visit.compareState.pickHeadset('valve-index')
        await flushPromises()
        presenter.toggleTabMeasure(4)
        const list = presenter.tabList.value

        if (list === undefined) throw new Error('no open list')
        expect(presenter.canTickHighest(list)).toBe(true)
        await presenter.tickHighest(list)
        expect(visit.compareState.measures.get('valve-index')?.map((pick) => pick.key)).toEqual(['4'])
    })

    it('loads the open tab’s older measures, with nothing to load while no tab is open', async () => {
        // With nothing matching, opening the list loads no older page for its highest measure.
        visit.compareState.filters.gaze = ['free']
        visit.compareState.filters.eyeDepth = ['almost-flush']
        const { presenter } = await startPresenter()

        visit.compareState.chooseTool('vrhp')
        await flushPromises()
        site.requested.length = 0
        await presenter.loadOlderTab()
        expect(site.requested).toEqual([])
        visit.compareState.pickHeadset('bigscreen-beyond-2')
        await flushPromises()
        visit.compareState.filters.gaze = []
        visit.compareState.filters.eyeDepth = []
        await flushPromises()
        expect(presenter.tabList.value?.published.map((listed) => listed.issue)).toEqual([12])
        await presenter.loadOlderTab()
        expect(presenter.tabList.value?.published.map((listed) => listed.issue)).toEqual([12, 5, 3])
    })
})
