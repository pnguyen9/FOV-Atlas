import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { shallowRef, type EffectScope } from 'vue'
import { useComparePresenter } from '../../src/pages/compare/useComparePresenter'
import { useCompareTable, type CompareTable } from '../../src/pages/compare/useCompareTable'
import type { Tool } from '../../src/lib/submission'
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

/** The table over the Compare presenter's rows for `tool`, once its figures have loaded. */
async function startTable(tool: Tool): Promise<CompareTable> {
    const index = shallowRef(await site.dataSource.loadIndex())
    const { result, scope } = runInVisit(visit, () => {
        const presenter = useComparePresenter({ index, view: () => 'table' })

        return useCompareTable({ tool: () => tool, rows: () => presenter.rows.value, measureRows: () => presenter.measureRows.value })
    })

    scopes.push(scope)
    visit.compareState.chooseTool(tool)
    await flushPromises()
    return result
}

const headsetNames = (table: CompareTable): string[] => table.headsetRows.value.map(({ row }) => row.name)

describe('useCompareTable', () => {
    it('sorts by the first shown column until another is chosen, either way', async () => {
        const table = await startTable('vrhp')

        expect(table.shownSort.value).toEqual({ column: 'highestWidth', descending: true })
        expect(headsetNames(table)).toEqual(['Valve Index', 'Bigscreen Beyond 2', 'HTC Vive'])
        table.sortBy('highestHeight')
        expect(visit.compareState.sort).toEqual({ column: 'highestHeight', descending: true })
        table.sortBy('highestHeight')
        expect(table.shownSort.value).toEqual({ column: 'highestHeight', descending: false })
        expect(headsetNames(table)[0]).toBe('Bigscreen Beyond 2')
        expect(headsetNames(table).at(-1)).toBe('HTC Vive')
    })

    it('shows and hides columns in the tool’s order, keeping the last one', async () => {
        const table = await startTable('vrhp')

        table.toggleColumn('renderedHorizontal')
        expect(table.shownColumns.value.map((column) => column.id).at(-1)).toBe('renderedHorizontal')
        expect(table.columnChips.value.find(({ column }) => column.id === 'renderedHorizontal')?.shown).toBe(true)
        table.toggleColumn('renderedHorizontal')
        expect(table.columnChips.value.find(({ column }) => column.id === 'renderedHorizontal')?.shown).toBe(false)
        visit.compareState.columns.vrhp = ['count']
        const lastShown = visit.compareState.columns.vrhp

        table.toggleColumn('count')
        expect(visit.compareState.columns.vrhp).toBe(lastShown)
        expect(table.shownColumns.value.map((column) => column.id)).toEqual(['count'])
        expect(table.shownSort.value.column).toBe('count')
    })

    it('gives each ticked headset its colour and puts its ticked measure on top', async () => {
        const table = await startTable('vrhp')

        visit.compareState.pickHeadset('valve-index')
        await flushPromises()
        expect(table.headsetRows.value.map(({ row, slot }) => [row.headset, slot])).toEqual([
            ['valve-index', 1],
            ['bigscreen-beyond-2', undefined],
            ['htc-vive', undefined],
        ])
        expect(table.pickedRows.value.map(({ row, header, stopComparing }) => [row.issue, header, stopComparing])).toEqual([
            [4, { before: '', after: ' · amber-kite #4' }, 'Stop comparing the measure sent by amber-kite in issue 4'],
        ])
    })

    it('names the visitor’s own measures as theirs', async () => {
        const table = await startTable('testhmd')

        visit.localMeasures.compareLocalMeasure(visit.localMeasures.addLocalMeasure({ ...testHmdQuest, headset: 'valve-index' }))
        await flushPromises()
        expect(table.pickedRows.value.map(({ header, stopComparing }) => [header, stopComparing])).toEqual([
            [{ before: '', after: ' · you' }, 'Stop comparing your measure'],
        ])
    })

    it('warns about a model whose units differ while a model-average column is shown', async () => {
        visit.localMeasures.compareLocalMeasure(visit.localMeasures.addLocalMeasure({ ...testHmdQuest, headset: 'valve-index' }))
        const table = await startTable('testhmd')

        expect(table.unitWarnings.value).toEqual([
            { headset: 'valve-index', text: 'Valve Index: headsets of this model differ by up to 10.0°, so the model average is only a rough reference.' },
        ])
        table.toggleColumn('averagedHorizontal')
        expect(table.unitWarnings.value).toEqual([])
    })
})
