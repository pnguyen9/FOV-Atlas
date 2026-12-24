import { describe, expect, it } from 'vitest'
import { figuresOf } from '../../src/lib/figures'
import { accumulate, aggregatePages, firstLeader, statOf, type Accumulator } from '../../src/lib/storeAggregation'
import { aggregateVersion, emptyPage, type Leader, type Page } from '../../src/lib/storeSchema'
import { withEntry } from '../../src/lib/storeUpdates'
import type { Submission } from '../../src/lib/submission'
import { atlasSubmission } from './fixtures'
import { vrhpBeyond } from './siteFixtures'

describe('accumulate', () => {
    it('keeps exact sums in hundredths, with the lowest and highest', () => {
        const accumulators = new Map<string, Accumulator>()

        for (const degrees of [0.1, 0.2, 0.3]) accumulate(accumulators, 'value', degrees)
        const accumulator = accumulators.get('value')

        expect(accumulator).toEqual({ count: 3, sum: 60, sumsq: 1400, min: 10, max: 30 })
        expect(accumulator === undefined ? null : statOf(accumulator)).toEqual({ count: 3, sum: 0.6, sumsq: 0.14, max: 0.3 })
    })
})

describe('aggregatePages', () => {
    const other = { ...atlasSubmission, measures: { ...atlasSubmission.measures, left: { ...atlasSubmission.measures.left, up: 40.1 } } }
    const pageOf = (pageNumber: number, submissions: readonly Submission[]): Page =>
        submissions.reduce(
            (current, submission, submissionIndex) =>
                withEntry(current, pageNumber * 10 + submissionIndex + 1, { author: 'someone', submission }),
            emptyPage('atlas', 'bigscreen-beyond-2', pageNumber),
        )
    const pages = [pageOf(0, [atlasSubmission, other]), pageOf(1, [{ ...atlasSubmission, gaze: 'free' as const }])]
    const aggregate = aggregatePages('atlas', 'bigscreen-beyond-2', pages)

    it('splits the submissions of every page into filter cells', () => {
        expect(aggregate.count).toBe(3)
        expect(Object.keys(aggregate.cells)).toEqual(['in-between|low|tuned|fixed|black', 'in-between|low|tuned|free|black'])
    })

    it('keeps combinable sums per direction', () => {
        const fixed = aggregate.cells['in-between|low|tuned|fixed|black']

        expect(fixed?.left.up).toEqual({ count: 2, sum: 82.8, sumsq: 3431.3, max: 42.7 })
        expect(fixed?.right.right).toEqual({ count: 2, sum: 107.6, sumsq: 5788.88, max: 53.8 })
        expect(fixed?.figures.horizontal?.count).toBe(2)
        expect(fixed?.figures.horizontalPastRendered).toEqual({ count: 2, sum: -3.2, sumsq: 5.12, max: -1.6 })
        expect(fixed?.left['up-up-left']).toBeUndefined()
    })

    it('keeps the first measure of each cell, the highest’s with its angles for the radar', () => {
        const fixed = aggregate.cells['in-between|low|tuned|fixed|black']

        expect(Object.keys(fixed?.leaders ?? {})).toEqual(['highest'])
        expect(fixed?.leaders.highest).toMatchObject({ issue: 1, author: 'someone', measures: atlasSubmission.measures })
        expect(aggregate.cells['in-between|low|tuned|free|black']?.leaders.highest?.issue).toBe(11)
    })

    it('keeps a first measure per eye pair for a tool measuring from the centre of each picture, without angles', () => {
        const page = withEntry(emptyPage('vrhp', 'bigscreen-beyond-2', 0), 3, { author: 'lens-fox', submission: vrhpBeyond })
        const [cell] = Object.values(aggregatePages('vrhp', 'bigscreen-beyond-2', [page]).cells)
        const leaders = cell?.leaders ?? {}

        expect(Object.keys(leaders)).toEqual(['highest', 'width', 'height', 'renderedWidth', 'renderedHeight', 'widthPastRendered', 'heightPastRendered'])
        expect(leaders.height).toEqual({ issue: 3, author: 'lens-fox', rank: [9693, 9667, 49737], figures: figuresOf(vrhpBeyond) })
    })

    it('is empty without entries', () => {
        expect(aggregatePages('vrhp', 'valve-index', [emptyPage('vrhp', 'valve-index', 0)])).toEqual({
            version: aggregateVersion,
            tool: 'vrhp',
            headset: 'valve-index',
            count: 0,
            cells: {},
        })
    })
})

describe('firstLeader', () => {
    const leaderOf = (issue: number, rank: Leader['rank']): Leader => ({ issue, author: 'someone', rank, figures: {} })

    it('takes the only leader there is', () => {
        const only = leaderOf(4, [100])

        expect(firstLeader(undefined, only)).toBe(only)
    })

    it('keeps whichever comes first in the ranking', () => {
        const higher = leaderOf(4, [200])
        const lower = leaderOf(9, [100])

        expect(firstLeader(higher, lower)).toBe(higher)
        expect(firstLeader(lower, higher)).toBe(higher)
    })
})
