import { beforeEach, describe, expect, it } from 'vitest'
import { compareRowOf, filteredAggregate, loadToolFigures } from '../../src/pages/toolFigures'
import type { Filters } from '../../src/lib/fovStats'
import { loadedValue } from '../../src/lib/publishedFiles'
import type { DataIndex } from '../../src/lib/storeSchema'
import { serveSite, type ServedSite } from './serveSite'
import { siteFiles } from './siteFixtures'

let site: ServedSite

beforeEach(() => {
    site = serveSite(siteFiles())
})

async function servedIndex(): Promise<DataIndex> {
    const dataIndex = loadedValue(await site.dataSource.loadIndex())

    if (dataIndex === null) throw new Error('the index did not load')
    site.requested.length = 0
    return dataIndex
}

describe('loadToolFigures', () => {
    it('loads the aggregates of the tool and the rendered averages when asked', async () => {
        const loaded = await loadToolFigures(site.dataSource, {
            dataIndex: await servedIndex(),
            tool: 'vrhp',
            headsets: ['bigscreen-beyond-2', 'valve-index', 'htc-vive'],
            averages: true,
        })

        expect([...loaded.aggregates.keys()]).toEqual(['bigscreen-beyond-2', 'valve-index', 'htc-vive'])
        expect(loadedValue(loaded.aggregates.get('valve-index'))?.count).toBe(1)
        expect(loaded.aggregates.get('htc-vive')?.ok).toBe(false)
        expect([...loaded.averages.keys()]).toEqual(['bigscreen-beyond-2', 'valve-index', 'htc-vive'])
        expect(loadedValue(loaded.averages.get('bigscreen-beyond-2'))?.headset).toBe('bigscreen-beyond-2')
    })

    it('leaves the rendered averages out unless asked', async () => {
        const loaded = await loadToolFigures(
            site.dataSource,
            { dataIndex: await servedIndex(), tool: 'wimfov', headsets: ['bigscreen-beyond-2'], averages: false },
        )

        expect([...loaded.aggregates.keys()]).toEqual(['bigscreen-beyond-2'])
        expect(loaded.averages.size).toBe(0)
        expect(site.requested.filter((path) => path.startsWith('data/rendered/'))).toEqual([])
    })
})

describe('compareRowOf', () => {
    const anyFilters: Filters = { eyeDepth: [], noseBridge: [], tuning: [], gaze: [] }

    it('takes the filtered figures, and counts every measure of the aggregate', async () => {
        const dataIndex = await servedIndex()
        const aggregate = await site.dataSource.loadFigures(dataIndex, 'vrhp', 'valve-index')
        const combined = filteredAggregate(aggregate, { ...anyFilters, gaze: ['free'] })
        const row = compareRowOf({ tool: 'vrhp', headset: 'valve-index', name: 'Valve Index', aggregate, combined, averaged: null })

        expect(row).toMatchObject({ key: 'valve-index', headset: 'valve-index', name: 'Valve Index', total: 1, averaged: null })
        expect(row.figures?.count).toBe(0)
    })

    it('has no figures and no measures while the aggregate is missing', () => {
        expect(compareRowOf({ tool: 'vrhp', headset: 'htc-vive', name: '', aggregate: undefined, combined: null, averaged: null })).toEqual({
            key: 'htc-vive',
            headset: 'htc-vive',
            name: '',
            figures: null,
            total: 0,
            averaged: null,
        })
    })
})
