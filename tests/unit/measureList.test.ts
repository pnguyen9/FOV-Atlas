import { beforeEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import {
    isLoading,
    listedEntries,
    listedEntry,
    loadOlder,
    loadUntilListed,
    matchingEntries,
    openMeasureList,
    type MeasureList,
} from '../../src/pages/measures/measureList'
import type { DataIndex } from '../../src/lib/storeSchema'
import type { Tool } from '../../src/lib/submission'
import { serveSite, type ServedSite } from './serveSite'
import { siteFiles, vrhpBeyond } from './siteFixtures'
import { freshVisitState, type VisitState } from './visitState'

const anyFilters = { eyeDepth: [], noseBridge: [], tuning: [], gaze: [], background: [] }
const beyondPages = ['data/submissions/vrhp/bigscreen-beyond-2/1.json', 'data/submissions/vrhp/bigscreen-beyond-2/0.json']

let site: ServedSite
let visit: VisitState
let dataIndex: DataIndex

beforeEach(async () => {
    site = serveSite(siteFiles())
    visit = freshVisitState(site.publishedFiles)
    const index = await site.dataSource.loadIndex()

    if (!index.ok) throw new Error('the test index did not load')
    dataIndex = index.value
    site.requested.length = 0
})

const listOf = (headset = 'bigscreen-beyond-2', tool: Tool = 'vrhp'): MeasureList =>
    openMeasureList({ dataSource: site.dataSource, dataIndex, tool, headset, localEntriesOf: visit.localMeasures.localEntriesOf })

const issues = (list: MeasureList): number[] => listedEntries(list).map((listed) => listed.issue)

describe('openMeasureList', () => {
    it('starts at the newest of the pages the index gives the headset', () => {
        const list = listOf()

        expect(list.nextPage).toBe(1)
        expect(list.published).toEqual([])
        expect(isLoading(list)).toBe(false)
    })

    it('has no page to load for a headset the index doesn’t list with the tool', async () => {
        const list = listOf('htc-vive-pro')

        expect(list.nextPage).toBe(-1)
        await loadOlder(list)
        expect(site.requested).toEqual([])
    })

    it('lists the visitor’s own measures of the tool and headset first', async () => {
        const issue = visit.localMeasures.addLocalMeasure(vrhpBeyond)

        visit.localMeasures.addLocalMeasure({ ...vrhpBeyond, headset: 'valve-index' })
        const list = listOf()

        await loadOlder(list)
        expect(issues(list)).toEqual([issue, 12])
        expect(listedEntry(list, issue)?.entry.submission).toEqual(vrhpBeyond)
    })
})

describe('loadOlder', () => {
    it('loads one page at a time, newest first, a second request joining the one under way', async () => {
        const list = listOf()
        const first = loadOlder(list)

        expect(loadOlder(list)).toBe(first)
        expect(isLoading(list)).toBe(true)
        await first
        expect(isLoading(list)).toBe(false)
        expect(site.requested).toEqual([beyondPages[0]])
        expect(issues(list)).toEqual([12])
        await loadOlder(list)
        expect(issues(list)).toEqual([12, 5, 3])
        expect(list.nextPage).toBe(-1)
        await loadOlder(list)
        expect(site.requested).toEqual(beyondPages)
    })

    it('marks a page that fails, keeping it to load again', async () => {
        site.failing.add(beyondPages[0] ?? '')
        const list = listOf()

        await loadOlder(list)
        expect(list.failed).toBe(true)
        expect(list.nextPage).toBe(1)
        expect(list.published).toEqual([])
        site.failing.clear()
        await loadOlder(list)
        expect(list.failed).toBe(false)
        expect(issues(list)).toEqual([12])
    })
})

describe('loadUntilListed', () => {
    it('loads older pages until every issue is listed', async () => {
        const list = listOf()

        await loadUntilListed(list, [5])
        expect(issues(list)).toEqual([12, 5, 3])
    })

    it('loads nothing for an issue already listed, or one of the visitor’s own', async () => {
        const list = listOf()

        await loadOlder(list)
        site.requested.length = 0
        await loadUntilListed(list, [12, -1])
        expect(site.requested).toEqual([])
    })

    it('stops once no page is left', async () => {
        const list = listOf()

        await loadUntilListed(list, [99])
        expect(site.requested).toEqual(beyondPages)
        expect(list.nextPage).toBe(-1)
    })

    it('stops at a page that fails', async () => {
        site.failing.add(beyondPages[1] ?? '')
        const list = listOf()

        await loadUntilListed(list, [3])
        expect(list.failed).toBe(true)
        expect(issues(list)).toEqual([12])
        expect(site.requested).toEqual(beyondPages)
    })

    it('waits for the page under way', async () => {
        let answer = (): void => {}
        const answered = new Promise<void>((resolve) => {
            answer = resolve
        })

        site.holdBack = () => answered
        const list = listOf()
        const loading = loadUntilListed(list, [12])

        await flushPromises()
        expect(issues(list)).toEqual([])
        answer()
        await loading
        expect(issues(list)).toEqual([12])
    })
})

describe('matchingEntries', () => {
    it('keeps the listed measures the filters let through', async () => {
        const list = listOf()

        await loadUntilListed(list, [3])
        expect(matchingEntries(list, anyFilters).map((listed) => listed.issue)).toEqual([12, 5, 3])
        expect(matchingEntries(list, { ...anyFilters, eyeDepth: ['deep-set'] }).map((listed) => listed.issue)).toEqual([5])
    })
})
