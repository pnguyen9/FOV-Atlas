import { describe, expect, it } from 'vitest'
import { messages } from './allMessages'
import { sortAfterClick, sortRowsBy, unsorted } from '../../src/lib/listSort'
import type { ListedEntry } from '../../src/lib/storeSchema'
import type { Submission } from '../../src/lib/submission'
import { measureListCells, measureListColumnsFor } from '../../src/pages/columns'
import {
    createSubmissionRows,
    senderNameOf,
    submissionColumnsFor,
    type SubmissionColumn,
    type SubmissionRow,
} from '../../src/pages/measures/submissionColumns'
import { vrhpBeyond, vrhpBeyondDeepSet, vrhpBeyondThird } from './siteFixtures'

const listed = (issue: number, author: string, submission: Submission, created?: string): ListedEntry => ({
    issue,
    entry: created === undefined ? { author, submission } : { author, submission, created },
})

const entries: readonly ListedEntry[] = [
    listed(12, 'quiet-owl', vrhpBeyond, '2026-11-03T10:00:00Z'),
    listed(7, 'amber-fox', vrhpBeyondDeepSet),
    listed(-1, 'ignored', vrhpBeyondThird),
]
const rows = createSubmissionRows()(entries)
const columns = submissionColumnsFor('vrhp', messages)
const columnOf = (id: string): SubmissionColumn => {
    const column = columns.find((candidate) => candidate.id === id)

    if (column === undefined) throw new Error(`no column ${id}`)
    return column
}
const issuesOf = (sorted: readonly SubmissionRow[]): number[] => sorted.map((row) => row.issue)
const sortedBy = (id: string, descending: boolean): number[] => issuesOf(sortRowsBy(rows, columns, { column: id, descending }))

describe('createSubmissionRows', () => {
    it('names each sender, the visitor’s own measure as “you”, and works out its cells', () => {
        expect(rows.map((row) => [row.issue, senderNameOf(row.naming, messages.measureList)])).toEqual([
            [12, 'quiet-owl'],
            [7, 'amber-fox'],
            [-1, 'you'],
        ])
        const [first] = rows

        expect(first?.figures).toEqual(measureListCells(vrhpBeyond))
        expect(first?.created).toBe('2026-11-03')
        expect(rows[1]?.created).toBeNull()
    })

    it('works an entry’s cells out once, when it is first listed', () => {
        const rowsOf = createSubmissionRows()
        const [once] = rowsOf(entries)
        const [again] = rowsOf(entries)

        expect(again?.figures).toBe(once?.figures)
        expect(again).not.toBe(once)
    })

    it('works the cells out anew for an entry replaced under the same issue', () => {
        const rowsOf = createSubmissionRows()
        const [before] = rowsOf([listed(-1, 'ignored', vrhpBeyond)])
        const [after] = rowsOf([listed(-1, 'ignored', vrhpBeyondDeepSet)])

        expect(after?.figures).not.toBe(before?.figures)
        expect(after?.figures).toEqual(measureListCells(vrhpBeyondDeepSet))
    })
})

describe('submissionColumnsFor', () => {
    it('heads the list’s own columns with the messages, and the tool’s figures with their short words', () => {
        const figureColumns = measureListColumnsFor('vrhp', messages.measureList)

        expect(columns.map((column) => column.label)).toEqual([
            'Sent by',
            'Eyes vs brow',
            'Nose bridge',
            'Tuning',
            'Gaze',
            'Background',
            'IPD',
            ...figureColumns.map((column) => column.label),
            'Rendered',
            'Facial interface',
        ])
        expect(columns.filter((column) => !column.words).map((column) => column.id)).toEqual(['ipd', ...figureColumns.map((column) => column.id)])
        expect(columnOf('highestWidth').title).toBe(figureColumns[0]?.title)
    })

    it('follows the tool’s figures', () => {
        expect(submissionColumnsFor('wimfov', messages).map((column) => column.id)).toContain('area')
        expect(submissionColumnsFor('wimfov', messages).map((column) => column.id)).not.toContain('highestWidth')
    })

    it('sorts each column by what its cells say', () => {
        const [beyond, deepSet] = rows

        if (beyond === undefined || deepSet === undefined) throw new Error('rows missing')
        expect(columns.map((column) => [column.id, column.value(deepSet)])).toEqual([
            ['sender', 'amber-fox'],
            ['eyeDepth', 0],
            ['noseBridge', 2],
            ['tuning', 'Physically modded'],
            ['gaze', 'Looked around'],
            ['background', undefined],
            ['ipd', undefined],
            ['highestWidth', deepSet.figures[0]?.value],
            ['highestHeight', deepSet.figures[1]?.value],
            ['widthGap', undefined],
            ['rendered', 'Not recorded'],
            ['facialInterface', undefined],
        ])
        expect([columnOf('ipd').value(beyond), columnOf('rendered').value(beyond), columnOf('facialInterface').value(beyond)]).toEqual([
            65,
            "From the tool's link",
            'Studioform 3 mm cushion',
        ])
    })
})

describe('sorting the submission columns', () => {
    it('keeps the list’s own order while unsorted, or sorted by a column the tool lacks', () => {
        expect(sortRowsBy(rows, columns, unsorted)).toBe(rows)
        expect(sortRowsBy(rows, columns, { column: 'area', descending: true })).toBe(rows)
    })

    it('sorts words A to Z and figures by size, either way', () => {
        expect(sortedBy('sender', false)).toEqual([7, 12, -1])
        expect(sortedBy('sender', true)).toEqual([-1, 12, 7])
        expect(sortedBy('ipd', true)).toEqual([12, -1, 7])
    })
})

describe('clicking a submission column', () => {
    it('starts figures largest first and words A to Z, and turns the sorted column around', () => {
        expect(sortAfterClick(unsorted, columnOf('ipd'))).toEqual({ column: 'ipd', descending: true })
        expect(sortAfterClick(unsorted, columnOf('sender'))).toEqual({ column: 'sender', descending: false })
        expect(sortAfterClick({ column: 'sender', descending: false }, columnOf('sender'))).toEqual({ column: 'sender', descending: true })
    })
})
