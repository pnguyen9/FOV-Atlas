import { describe, expect, it } from 'vitest'
import { messages } from '../../src/i18n/generated/en'
import { compareColumnIds, defaultColumnsFor, withArea } from '../../src/lib/compareColumnIds'
import { columnsFor } from '../../src/pages/columns'
import { tools } from '../../src/lib/submission'

describe('compareColumnIds', () => {
    it('names each column once', () => {
        expect(new Set(compareColumnIds).size).toBe(compareColumnIds.length)
    })
    it('covers every column a tool offers or shows first', () => {
        for (const tool of tools) {
            const offered = [...columnsFor(tool, messages.compare).map((column) => column.id), ...defaultColumnsFor(tool)]

            expect(offered.filter((id) => !compareColumnIds.includes(id))).toEqual([])
        }
    })
})

describe('withArea', () => {
    it('leads with the area columns for a tool whose measures carry an area', () => {
        expect(withArea('atlas', ['count'])).toEqual(['area', 'count'])
        expect(withArea('wimfov', ['count'], ['area', 'overlapArea'])).toEqual(['area', 'overlapArea', 'count'])
    })
    it('leaves the ids alone for a tool without one', () => {
        expect(withArea('vrhp', ['count'])).toEqual(['count'])
        expect(withArea('testhmd', ['count'], ['area', 'overlapArea'])).toEqual(['count'])
    })
})

describe('defaultColumnsFor', () => {
    it('shows a few columns first for every tool, the area first where there is one', () => {
        for (const tool of tools) expect(defaultColumnsFor(tool).length).toBeGreaterThan(1)
        expect(defaultColumnsFor('atlas')[0]).toBe('area')
        expect(defaultColumnsFor('vrhp')).toEqual(['highestWidth', 'highestHeight', 'highestHorizontal', 'highestVertical', 'outerCorner', 'count', 'widthGap'])
    })
    it('gives each call its own list, which the visitor’s changes can edit', () => {
        const first = defaultColumnsFor('wimfov')

        first.pop()
        expect(defaultColumnsFor('wimfov')).not.toEqual(first)
    })
})
