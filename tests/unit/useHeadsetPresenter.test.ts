import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { ref, shallowRef, type EffectScope } from 'vue'
import { useHeadsetPresenter, type HeadsetPresenter } from '../../src/pages/headset/useHeadsetPresenter'
import type { LinkedMeasure } from '../../src/lib/hashRoute'
import type { Loaded } from '../../src/lib/publishedFiles'
import type { DataIndex } from '../../src/lib/storeSchema'
import { serveSite, type ServedSite } from './serveSite'
import { siteFiles, testHmdQuest } from './siteFixtures'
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

interface Started {
    readonly presenter: HeadsetPresenter
    readonly headset: { value: string }
    readonly measure: { value: LinkedMeasure | null }
}

async function startPresenter(initialHeadset = 'bigscreen-beyond-2', initialMeasure: LinkedMeasure | null = null): Promise<Started> {
    const index = shallowRef<Loaded<DataIndex> | null>(await site.dataSource.loadIndex())

    site.requested.length = 0
    const headset = ref(initialHeadset)
    const measure = ref<LinkedMeasure | null>(initialMeasure)
    const { result, scope } = runInVisit(visit, () => useHeadsetPresenter({ index, headset: () => headset.value, measure: () => measure.value }))

    scopes.push(scope)
    await flushPromises()
    return { presenter: result, headset, measure }
}

const tickedIssues = (presenter: HeadsetPresenter): number[] => [...presenter.slots.value.keys()]
const shownIssues = (presenter: HeadsetPresenter): number[] => presenter.shownEntries.value.map((listed) => listed.issue)

describe('useHeadsetPresenter', () => {
    it('has no tool until the index arrives, then opens on the first the model was measured with', async () => {
        const index = shallowRef<Loaded<DataIndex> | null>(null)
        const { result: presenter, scope } = runInVisit(visit, () => useHeadsetPresenter({ index, headset: () => 'bigscreen-beyond-2', measure: () => null }))

        scopes.push(scope)
        expect(presenter.tool.value).toBeNull()
        expect(presenter.toolOptions.value).toEqual([])
        expect(presenter.showsAverage.value).toBe(true)
        index.value = await site.dataSource.loadIndex()
        await flushPromises()
        expect(presenter.toolOptions.value.map((option) => option.label)).toEqual(['FOV Atlas', 'VR Headset Picker', 'WIMFOV'])
        expect(presenter.tool.value).toBe('atlas')
    })

    it('opens on the tool picked on Compare, then on the one picked here, among those the model has', async () => {
        visit.compareState.tool = 'wimfov'
        const { presenter } = await startPresenter()

        expect(presenter.tool.value).toBe('wimfov')
        presenter.chooseTool('vrhp')
        expect(presenter.tool.value).toBe('vrhp')
        presenter.chooseTool('testhmd')
        expect(presenter.tool.value).toBe('wimfov')
    })

    it('offers a tool with only the visitor’s own measure, loading no figures for it', async () => {
        visit.localMeasures.addLocalMeasure({ ...testHmdQuest, headset: 'bigscreen-beyond-2' })
        const { presenter } = await startPresenter()

        presenter.chooseTool('testhmd')
        await flushPromises()
        expect(presenter.toolOptions.value.map((option) => option.value)).toContain('testhmd')
        expect(site.requested).not.toContain('data/aggregates/testhmd/bigscreen-beyond-2.json')
        expect(presenter.list.value?.localEntries()).toHaveLength(1)
    })

    it('loads the tool’s figures and first page, counting what the filters let through', async () => {
        visit.compareState.tool = 'vrhp'
        const { presenter } = await startPresenter()

        expect(presenter.aggregate.value?.ok).toBe(true)
        expect(presenter.filterCounts.value).toEqual({ matching: 3, total: 3, toolName: 'VR Headset Picker' })
        expect(presenter.headlines.value.map((headline) => headline.label))
            .toEqual(['Highest width L / R', 'Width gap L / R', 'Highest height L / R', 'Height gap L / R'])
        expect(presenter.headlines.value[0]?.value).toBe('97.0° / 95.8°')
        expect(shownIssues(presenter)).toEqual([12, 5, 3])
        visit.compareState.filters.eyeDepth = ['deep-set']
        expect(presenter.filterCounts.value).toEqual({ matching: 1, total: 3, toolName: 'VR Headset Picker' })
        expect(shownIssues(presenter)).toEqual([5])
    })

    it('has no figures to count while they load, or when they fail', async () => {
        visit.compareState.tool = 'vrhp'
        site.failing.add('data/aggregates/vrhp/bigscreen-beyond-2.json')
        const { presenter } = await startPresenter()

        expect(presenter.aggregate.value?.ok).toBe(false)
        expect(presenter.combined.value).toBeNull()
        expect(presenter.filterCounts.value).toBeNull()
        expect(presenter.headlines.value).toEqual([])
        expect(presenter.totalCount.value).toBe(0)
    })

    it('ticks the highest on opening, and unticks it when the filters hide it', async () => {
        visit.compareState.tool = 'vrhp'
        const { presenter } = await startPresenter()

        expect([...presenter.slots.value]).toEqual([[3, 2]])
        visit.compareState.filters.eyeDepth = ['deep-set']
        await flushPromises()
        expect(tickedIssues(presenter)).toEqual([])
        const list = presenter.list.value

        if (list === null) throw new Error('no list')
        await presenter.tickHighest(list)
        expect(tickedIssues(presenter)).toEqual([5])
    })

    it('ticks the measure a link names alone, on its tool, or the highest when it is not published', async () => {
        visit.compareState.tool = 'wimfov'
        const { presenter, measure } = await startPresenter('bigscreen-beyond-2', { tool: 'vrhp', issue: 5 })

        expect(presenter.tool.value).toBe('vrhp')
        expect(tickedIssues(presenter)).toEqual([5])
        measure.value = { tool: 'atlas', issue: 10 }
        await flushPromises()
        expect(presenter.tool.value).toBe('atlas')
        expect(tickedIssues(presenter)).toEqual([10])
        measure.value = { tool: 'atlas', issue: 99 }
        await flushPromises()
        expect(tickedIssues(presenter)).toEqual([presenter.combined.value?.stats.leaders.highest?.issue])
    })

    it('drops the answers for a headset left while they load', async () => {
        visit.compareState.tool = 'vrhp'
        let answerLeftHeadset = (): void => {}
        const leftHeadsetAnswered = new Promise<void>((resolve) => {
            answerLeftHeadset = resolve
        })

        site.holdBack = (path) => (path.includes('bigscreen-beyond-2') ? leftHeadsetAnswered : Promise.resolve())
        const { presenter, headset } = await startPresenter()

        expect(presenter.aggregate.value).toBeNull()
        headset.value = 'valve-index'
        await flushPromises()
        answerLeftHeadset()
        await flushPromises()
        expect(presenter.list.value?.headset).toBe('valve-index')
        expect(shownIssues(presenter)).toEqual([4])
        expect(presenter.filterCounts.value).toMatchObject({ matching: 1, total: 1 })
    })

    it('loads the model’s averaged rendered field of view only for the tools that show it', async () => {
        visit.compareState.tool = 'wimfov'
        const { presenter } = await startPresenter()

        expect(presenter.showsAverage.value).toBe(false)
        expect(presenter.average.value).toBeNull()
        expect(site.requested).not.toContain('data/rendered/bigscreen-beyond-2.json')
        presenter.chooseTool('atlas')
        await flushPromises()
        expect(presenter.showsAverage.value).toBe(true)
        expect(presenter.average.value?.ok).toBe(true)
    })

    it('draws everyone’s mean first, then each ticked measure in its own colour', async () => {
        visit.compareState.tool = 'vrhp'
        const { presenter } = await startPresenter()

        presenter.togglePicked(12)
        expect(presenter.radarSeries.value.map((series) => [series.label, series.colour])).toEqual([
            ['Everyone · mean (n=3)', 1],
            ['lens-fox · issue #3', 2],
            ['nova-wren · issue #12', 3],
        ])
        presenter.togglePicked(3)
        presenter.togglePicked(12)
        expect(presenter.radarSeries.value).toHaveLength(1)
        expect(presenter.emptyRadarText.value).toBe('Nothing to draw: tick measures in the list below, or show the mean.')
        expect(presenter.full.value).toBe(false)
    })

    it('is full once every measure colour is taken, and ticks no further measure', async () => {
        visit.compareState.tool = 'vrhp'
        const { presenter } = await startPresenter()
        const furtherIssues = [12, 20, 21, 22, 23, 24]

        for (const issue of furtherIssues) {
            expect(presenter.full.value).toBe(false)
            presenter.togglePicked(issue)
        }
        expect(presenter.full.value).toBe(true)
        presenter.togglePicked(25)
        expect(tickedIssues(presenter)).toEqual([3, ...furtherIssues])
        presenter.togglePicked(20)
        expect(presenter.full.value).toBe(false)
    })

    it('says no measure matches when the filters let none through', async () => {
        visit.compareState.tool = 'vrhp'
        const { presenter } = await startPresenter()

        visit.compareState.filters.gaze = ['free']
        visit.compareState.filters.eyeDepth = ['almost-flush']
        expect(presenter.combined.value?.count).toBe(0)
        expect(presenter.emptyRadarText.value).toContain('no measure matches the filters')
    })

    it('loads older measures page by page, until none is left', async () => {
        visit.compareState.tool = 'vrhp'
        // With nothing matching, opening the list loads no older page for its highest measure.
        visit.compareState.filters.gaze = ['free']
        visit.compareState.filters.eyeDepth = ['almost-flush']
        const { presenter } = await startPresenter()

        visit.compareState.filters.gaze = []
        visit.compareState.filters.eyeDepth = []
        await flushPromises()
        expect(shownIssues(presenter)).toEqual([12])
        await presenter.loadOlderMeasures()
        expect(shownIssues(presenter)).toEqual([12, 5, 3])
        site.requested.length = 0
        await presenter.loadOlderMeasures()
        expect(site.requested).toEqual([])
    })
})
