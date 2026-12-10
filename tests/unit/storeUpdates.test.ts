import { describe, expect, it } from 'vitest'
import { emptyContributor, emptyIndex, emptyLookup, emptyPage } from '../../src/lib/storeSchema'
import { withContributorMeasure, withEntry, withLocation, withoutEntry, withRendered, withSummary } from '../../src/lib/storeUpdates'
import { atlasSubmission } from './fixtures'

describe('withEntry / withoutEntry', () => {
    it('adds, replaces and removes entries by issue number', () => {
        const page = withEntry(emptyPage('atlas', 'bigscreen-beyond-2', 0), 12, { author: 'someone', submission: atlasSubmission })
        const replaced = withEntry(page, 12, { author: 'someone', submission: { ...atlasSubmission, ipd: 60 } })

        expect(Object.keys(replaced.entries)).toEqual(['12'])
        expect(replaced.entries['12']?.submission.ipd).toBe(60)
        expect(withoutEntry(replaced, 12).entries).toEqual({})
        expect(withoutEntry(replaced, 13).entries).toEqual(replaced.entries)
    })
})

describe('withLocation', () => {
    const location = { tool: 'atlas', headset: 'valve-index', page: 0 } as const
    const lookup = withLocation(withLocation(emptyLookup(2), 2001, location), 2000, { ...location, page: 4 })

    it('adds issues in order, replaces and removes them', () => {
        expect(Object.keys(lookup.issues)).toEqual(['2000', '2001'])
        expect(withLocation(lookup, 2001, { ...location, tool: 'vrhp' }).issues['2001']?.tool).toBe('vrhp')
        expect(withLocation(lookup, 2000, null).issues).toEqual({ 2001: location })
    })
})

describe('withContributorMeasure', () => {
    const location = { tool: 'wimfov', headset: 'valve-index', page: 0 } as const
    const contributor = withContributorMeasure(
        withContributorMeasure(emptyContributor('Lens-Fox'), 'Lens-Fox', 12, location),
        'Lens-Fox',
        3,
        { ...location, tool: 'atlas' },
    )

    it('adds measures in issue order, moves and removes them, under the latest spelling', () => {
        expect(Object.keys(contributor.measures)).toEqual(['3', '12'])
        const moved = withContributorMeasure(contributor, 'lens-fox', 12, { ...location, page: 2 })

        expect(moved.author).toBe('lens-fox')
        expect(moved.measures['12']?.page).toBe(2)
        expect(withContributorMeasure(contributor, 'Lens-Fox', 3, null).measures).toEqual({ 12: location })
    })
})

describe('withSummary / withRendered', () => {
    it('summarises submissions per tool and headset, dropping empty ones', () => {
        const first = withSummary(emptyIndex(), 'vrhp', 'valve-index', { count: 2, pages: 1 })
        const second = withSummary(first, 'vrhp', 'bigscreen-beyond-2', { count: 1, pages: 1 })

        expect(Object.keys(second.headsets.vrhp ?? {})).toEqual(['bigscreen-beyond-2', 'valve-index'])
        const third = withSummary(second, 'atlas', 'valve-index', { count: 101, pages: 2 })

        expect(withSummary(withSummary(third, 'vrhp', 'valve-index', null), 'vrhp', 'bigscreen-beyond-2', null)).toEqual({
            version: 1,
            headsets: { atlas: { 'valve-index': { count: 101, pages: 2 } } },
        })
    })

    it('lists the headsets with an averaged rendered field of view, leaving the list out once empty', () => {
        const index = withRendered(withRendered(emptyIndex(), 'valve-index', 2), 'bigscreen-beyond-2', 1)

        expect(index.rendered).toEqual({ 'bigscreen-beyond-2': 1, 'valve-index': 2 })
        expect(Object.keys(index.rendered ?? {})).toEqual(['bigscreen-beyond-2', 'valve-index'])
        expect(withRendered(withRendered(index, 'valve-index', null), 'bigscreen-beyond-2', null)).toEqual(emptyIndex())
    })
})
