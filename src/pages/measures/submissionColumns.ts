/**
 * The columns of a list of single measures and the rows they sort: who sent each measure, its face
 * fit and setup, then the tool's figures (Compare's `measureListColumnsFor`). Each header sorts the
 * list by its column.
 */

import type { Messages } from '../../i18n/messages.ts'
import type { ListedEntry, StoredEntry } from '../../lib/storeSchema.ts'
import type { Submission, Tool } from '../../lib/submission.ts'
import { measureNamingOf, type MeasureNaming } from '../../state/localMeasures.ts'
import { measureListCells, measureListSortColumnsFor, type MeasureListCell, type MeasureListSortColumn } from '../columns.ts'
import { attributeColumnsOf, renderedColumnOf } from './attributeColumns.ts'
import { sentDetailsOf, type SentDetails } from './sentDetails.ts'

interface EntryCells extends SentDetails {
    readonly figures: readonly MeasureListCell[]
}

export interface SubmissionRow extends EntryCells {
    readonly issue: number
    readonly entry: StoredEntry
    readonly naming: MeasureNaming
}

const cellsOf = (entry: StoredEntry): EntryCells => ({
    figures: measureListCells(entry.submission),
    ...sentDetailsOf(entry),
})

/**
 * A function turning listed entries into rows. A stored entry never changes, so the function works
 * out an entry's cells once, when it first lists it, and reuses them after.
 */
export function createSubmissionRows(): (entries: readonly ListedEntry[]) => SubmissionRow[] {
    const cellsByEntry = new WeakMap<StoredEntry, EntryCells>()
    const cachedCellsOf = (entry: StoredEntry): EntryCells => {
        const known = cellsByEntry.get(entry)

        if (known !== undefined) return known
        const cells = cellsOf(entry)

        cellsByEntry.set(entry, cells)
        return cells
    }

    return (entries) =>
        entries.map((listed) => ({ issue: listed.issue, entry: listed.entry, naming: measureNamingOf(listed), ...cachedCellsOf(listed.entry) }))
}

export type SubmissionColumn = MeasureListSortColumn<SubmissionRow>

/** The words the list's own columns are headed and sorted by. */
export type SubmissionListWords = Pick<Messages, 'measureList' | 'ceiling' | 'measureLabels'>

/** The sender's name as the list shows it: the GitHub login, or the visitor's own word. */
export const senderNameOf = (naming: MeasureNaming, words: Messages['measureList']): string => (naming.local ? words.you : naming.sender)

/** The list's columns for the tool, in table order. */
export function submissionColumnsFor(tool: Tool, words: SubmissionListWords): SubmissionColumn[] {
    const submissionOf = (row: SubmissionRow): Submission => row.entry.submission

    return [
        { id: 'sender', label: words.measureList.columns.sender, words: true, value: (row) => senderNameOf(row.naming, words.measureList) },
        ...attributeColumnsOf(submissionOf, words),
        ...measureListSortColumnsFor<SubmissionRow>(tool, words.measureList),
        renderedColumnOf(submissionOf, words),
        {
            id: 'facialInterface',
            label: words.measureList.columns.facialInterface,
            words: true,
            value: (row) => submissionOf(row).facialInterface || undefined,
        },
    ]
}
