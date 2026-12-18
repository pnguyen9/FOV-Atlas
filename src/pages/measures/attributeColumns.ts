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

/** The attribute columns in table order, which `attributeCellsOf` lays its cells out by too. */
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

/** One measure's cell under an attribute column. */
export interface AttributeCell {
    readonly id: AttributeColumnId
    readonly text: string
    readonly className?: string | undefined
    /** What the cell says on hover. */
    readonly hint?: string | undefined
    /** Free text shown below the cell's words. */
    readonly details?: string | undefined
}

/**
 * A measure's cells under the attribute columns, in table order: face fit with its hint on hover,
 * tuning, gaze and lens IPD. Without `tuningDetails`, for a list that shows the measurer's own
 * tuning details elsewhere, the tuning cell leaves them out.
 */
export function attributeCellsOf(submission: Submission, { measureList, measureLabels }: AttributeWords, tuningDetails: boolean): AttributeCell[] {
    const { face, gaze, ipd, tuning } = submission
    const cellOf = (id: AttributeColumnId): AttributeCell => {
        switch (id) {
            case 'eyeDepth':
                return {
                    id,
                    text: wordsFor(measureLabels.eyeDepths, face.eyeDepth),
                    className: 'text-cell',
                    hint: wordsFor(measureLabels.eyeDepthHints, face.eyeDepth),
                }
            case 'noseBridge':
                return {
                    id,
                    text: wordsFor(measureLabels.noseBridges, face.noseBridge),
                    className: 'text-cell',
                    hint: wordsFor(measureLabels.noseBridgeHints, face.noseBridge),
                }
            case 'tuning':
                return {
                    id,
                    text: wordsFor(measureLabels.tunings, tuningOf(submission)),
                    className: tuningDetails ? 'text-cell long-text' : 'text-cell',
                    details: tuningDetails && tuning.details !== '' ? tuning.details : undefined,
                }
            case 'gaze':
                return { id, text: wordsFor(measureLabels.gazes, gaze), className: 'text-cell' }
            case 'ipd':
                return { id, text: ipd === null ? '—' : measureList.ipd({ ipd }) }
        }
    }

    return attributeColumnIds.map(cellOf)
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
