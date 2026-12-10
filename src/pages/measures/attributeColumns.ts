/**
 * The columns every list of single measures shares for each measure's face fit and setup: the
 * attributes the soft filters choose by, the lens IPD, and where the rendered field of view came
 * from. The headset pages, Compare's tabs and a contributor's page head, word and sort them alike;
 * `AttributeCells.vue` and `RenderedCell.vue` show their cells.
 */

import { wordsFor, type Messages } from '../../i18n/messages.ts'
import { tuningOf } from '../../lib/storeSchema.ts'
import { eyeDepths, noseBridges, type Submission } from '../../lib/submission.ts'
import type { MeasureListSortColumn } from '../columns.ts'

/** The words the attribute columns are headed and sorted by. */
export type AttributeWords = Pick<Messages, 'measureList' | 'measureLabels'>

/** The attribute columns in table order, which `AttributeCells.vue` lays its cells out by too. */
export const attributeColumnIds = ['eyeDepth', 'noseBridge', 'tuning', 'gaze', 'ipd'] as const
export type AttributeColumnId = (typeof attributeColumnIds)[number]

/**
 * The face fit, tuning, gaze and IPD columns of rows whose measure `submissionOf` gives, in table
 * order; face fits sort from one end of their scale to the other.
 */
export function attributeColumnsOf<Row>(submissionOf: (row: Row) => Submission, { measureList, measureLabels }: AttributeWords): MeasureListSortColumn<Row>[] {
    const attributes = measureLabels.attributes
    const columnOf = (id: AttributeColumnId): MeasureListSortColumn<Row> => {
        switch (id) {
            case 'eyeDepth':
                return { id, label: attributes.eyeDepth, words: true, value: (row) => eyeDepths.indexOf(submissionOf(row).face.eyeDepth) }
            case 'noseBridge':
                return { id, label: attributes.noseBridge, words: true, value: (row) => noseBridges.indexOf(submissionOf(row).face.noseBridge) }
            case 'tuning':
                return { id, label: attributes.tuning, words: true, value: (row) => wordsFor(measureLabels.tunings, tuningOf(submissionOf(row))) }
            case 'gaze':
                return { id, label: attributes.gaze, words: true, value: (row) => wordsFor(measureLabels.gazes, submissionOf(row).gaze) }
            case 'ipd':
                return { id, label: measureList.columns.ipd, words: false, value: (row) => submissionOf(row).ipd ?? undefined }
        }
    }

    return attributeColumnIds.map(columnOf)
}

/** The column saying where a measure's rendered field of view came from. */
export const renderedColumnOf = <Row>(
    submissionOf: (row: Row) => Submission,
    { measureList, ceiling }: Pick<Messages, 'measureList' | 'ceiling'>,
): MeasureListSortColumn<Row> => ({
    id: 'rendered',
    label: measureList.columns.rendered,
    words: true,
    value: (row) => wordsFor(ceiling.source, submissionOf(row).ceiling.source),
})
