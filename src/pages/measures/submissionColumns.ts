/**
 * The columns of a list of single measures and the rows they sort: who sent each measure, its face
 * fit and setup, then the tool's figures (Compare's `measureListColumnsFor`). Each header sorts the
 * list by its column.
 */

import { wordsFor, type Messages } from '../../i18n/messages.ts'
import { tuningOf, type ListedEntry, type StoredEntry } from '../../lib/storeSchema.ts'
import { eyeDepths, noseBridges, type Tool } from '../../lib/submission.ts'
import { measureNamingOf, type MeasureNaming } from '../../state/localMeasures.ts'
import { measureListCells, measureListSortColumnsFor, type MeasureListCell, type MeasureListSortColumn } from '../columns.ts'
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

/** The list's columns for the tool, in table order; face fits sort from one end of their scale to the other. */
export function submissionColumnsFor(tool: Tool, { measureList, ceiling, measureLabels }: SubmissionListWords): SubmissionColumn[] {
  const labels = measureList.columns
  const attributes = measureLabels.attributes
  return [
    { id: 'sender', label: labels.sender, words: true, value: (row) => senderNameOf(row.naming, measureList) },
    { id: 'eyeDepth', label: attributes.eyeDepth, words: true, value: (row) => eyeDepths.indexOf(row.entry.submission.face.eyeDepth) },
    { id: 'noseBridge', label: attributes.noseBridge, words: true, value: (row) => noseBridges.indexOf(row.entry.submission.face.noseBridge) },
    { id: 'tuning', label: attributes.tuning, words: true, value: (row) => wordsFor(measureLabels.tunings, tuningOf(row.entry.submission)) },
    { id: 'gaze', label: attributes.gaze, words: true, value: (row) => wordsFor(measureLabels.gazes, row.entry.submission.gaze) },
    { id: 'ipd', label: labels.ipd, words: false, value: (row) => row.entry.submission.ipd ?? undefined },
    ...measureListSortColumnsFor<SubmissionRow>(tool, measureList),
    { id: 'rendered', label: labels.rendered, words: true, value: (row) => wordsFor(ceiling.source, row.entry.submission.ceiling.source) },
    { id: 'facialInterface', label: labels.facialInterface, words: true, value: (row) => row.entry.submission.facialInterface || undefined },
  ]
}
