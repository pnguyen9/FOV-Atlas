import { describe, expect, it } from 'vitest'
import { store } from '../../src/lib/storeFiles'
import { rebuildAggregates, rebuildContributors } from '../../src/lib/storeMaintenance'
import { aggregatePath, contributorPath } from '../../src/lib/storeLayout'
import { parseContributor } from '../../src/lib/storeSchema'
import { atlasSubmission } from './fixtures'
import { atlasPage, memoryFiles, valveSubmission } from './actionFixtures'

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
