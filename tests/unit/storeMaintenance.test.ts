import { describe, expect, it } from 'vitest'
import { store } from '../../src/lib/storeFiles'
import { backfillCreated, rebuildAggregates, rebuildContributors } from '../../src/lib/storeMaintenance'
import { aggregatePath, contributorPath, pagePath } from '../../src/lib/storeLayout'
import { parseContributor, parsePage } from '../../src/lib/storeSchema'
import type { Tool } from '../../src/lib/submission'
import { atlasSubmission } from './fixtures'
import { atlasPage, memoryFiles, openedAt, valveSubmission, type MemoryFiles } from './actionFixtures'

describe('backfillCreated', () => {
    const datesOf = (files: MemoryFiles, tool: Tool, headset: string): Record<string, string | undefined> =>
        Object.fromEntries(
            Object.entries(parsePage(files.contents.get(pagePath(tool, headset, 0)) ?? '', tool, headset, 0)?.entries ?? {}).map(
                ([issue, entry]) => [issue, entry.created],
            ),
        )

    it('dates every entry without a date, checks each answer, and leaves dated entries alone', async () => {
        const files = memoryFiles()

        store(files, 1, 'someone', null, atlasSubmission)
        store(files, 2, 'someone', '2026-11-01T00:00:00Z', atlasSubmission)
        store(files, 3, 'someone', null, atlasSubmission)
        store(files, 4, 'someone', null, valveSubmission)
        const answers = new Map<number, unknown>([
            [1, openedAt],
            [3, '2026-11-24'],
            [4, '2026-11-25T12:00:00Z'],
        ])
        const asked: number[] = []
        const result = await backfillCreated(files, (issue) => {
            asked.push(issue)
            return Promise.resolve(answers.get(issue))
        })

        expect(result).toEqual({ dated: [1, 4], undated: [3] })
        expect(asked.sort()).toEqual([1, 3, 4])
        expect(datesOf(files, 'atlas', 'bigscreen-beyond-2')).toEqual({ 1: openedAt, 2: '2026-11-01T00:00:00Z', 3: undefined })
        expect(datesOf(files, 'testhmd', 'valve-index')).toEqual({ 4: '2026-11-25T12:00:00Z' })
        expect(Object.keys(parsePage(files.contents.get(atlasPage) ?? '', 'atlas', 'bigscreen-beyond-2', 0)?.entries ?? {})).toEqual(['1', '2', '3'])
    })

    it('writes nothing when asking fails', async () => {
        const files = memoryFiles()

        store(files, 1, 'someone', null, atlasSubmission)
        store(files, 2, 'someone', null, valveSubmission)
        const before = new Map(files.contents)

        await expect(
            backfillCreated(files, (issue) => (issue === 2 ? Promise.reject(new Error('offline')) : Promise.resolve(openedAt))),
        ).rejects.toThrow('offline')
        expect(files.contents).toEqual(before)
    })

    it('writes nothing when every entry is dated', async () => {
        const files = memoryFiles()

        store(files, 1, 'someone', openedAt, atlasSubmission)
        const before = new Map(files.contents)

        expect(await backfillCreated(files, () => Promise.reject(new Error('not asked')))).toEqual({ dated: [], undated: [] })
        expect(files.contents).toEqual(before)
    })
})

describe('rebuildAggregates', () => {
    it('rewrites every headset’s aggregate from its pages', () => {
        const files = memoryFiles()

        store(files, 1, 'someone', null, atlasSubmission)
        store(files, 2, 'someone', null, valveSubmission)
        const atlasAggregate = aggregatePath('atlas', 'bigscreen-beyond-2')
        const built = files.contents.get(atlasAggregate)

        files.write(atlasAggregate, 'stale')
        files.remove(aggregatePath('testhmd', 'valve-index'))
        expect(rebuildAggregates(files)).toBe(2)
        expect(files.contents.get(atlasAggregate)).toBe(built)
        expect(files.contents.get(aggregatePath('testhmd', 'valve-index'))).toContain('"count": 1')
    })

    it('refuses a missing page the index lists', () => {
        const files = memoryFiles()

        store(files, 1, 'someone', null, atlasSubmission)
        files.remove(atlasPage)
        expect(() => rebuildAggregates(files)).toThrow(`${atlasPage} is missing`)
    })

    it('writes nothing without an index', () => {
        expect(rebuildAggregates(memoryFiles())).toBe(0)
    })
})

describe('rebuildContributors', () => {
    it('rebuilds every person’s file from the pages', () => {
        const files = memoryFiles()

        store(files, 1, 'someone', null, atlasSubmission)
        store(files, 2, 'Other', null, valveSubmission)
        store(files, 3, 'someone', null, valveSubmission)
        const built = files.contents.get(contributorPath('someone'))

        files.remove(contributorPath('someone'))
        files.write(contributorPath('other'), 'stale')
        expect(rebuildContributors(files)).toBe(2)
        expect(files.contents.get(contributorPath('someone'))).toBe(built)
        expect(parseContributor(files.contents.get(contributorPath('other')) ?? '', 'other')?.measures).toEqual({
            2: { tool: 'testhmd', headset: 'valve-index', page: 0 },
        })
    })
})
