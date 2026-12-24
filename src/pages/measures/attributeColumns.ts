/**
 * The columns every list of single measures shares for each measure's face fit and setup: the
 * attributes the soft filters choose by, the lens IPD, and where the rendered field of view came
 * from. The headset pages, Compare's tabs and a contributor's page head, word and sort them alike;
 * `AttributeCells.vue` and `RenderedCell.vue` show their cells.
 */

import { wordsFor, type Messages } from '../../i18n/messages.ts'
import { missingValue } from '../../lib/degrees.ts'
import { tuningOf } from '../../lib/storeSchema.ts'
import { eyeDepths, noseBridges, type Submission } from '../../lib/submission.ts'
import type { SortValue } from '../../lib/listSort.ts'
import type { MeasureListSortColumn } from '../columns.ts'

/** The words the attribute columns are headed and sorted by. */
export type AttributeWords = Pick<Messages, 'measureList' | 'measureLabels'>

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

/** How one attribute column is headed, sorted and filled. */
interface AttributeColumn {
    readonly label: (words: AttributeWords) => string
    /** Words, left-aligned and sorted A to Z first; figures sort largest first. */
    readonly words: boolean
    readonly sortValue: (submission: Submission, words: AttributeWords) => SortValue
    readonly cell: (submission: Submission, words: AttributeWords, tuningDetails: boolean) => Omit<AttributeCell, 'id'>
}

/** The attribute columns in table order; face fits sort from one end of their scale to the other. */
const attributeColumns = {
    eyeDepth: {
        label: ({ measureLabels }) => measureLabels.attributes.eyeDepth,
        words: true,
        sortValue: ({ face }) => eyeDepths.indexOf(face.eyeDepth),
        cell: ({ face }, { measureLabels }) => ({
            text: wordsFor(measureLabels.eyeDepths, face.eyeDepth),
            className: 'text-cell',
            hint: wordsFor(measureLabels.eyeDepthHints, face.eyeDepth),
        }),
    },
    noseBridge: {
        label: ({ measureLabels }) => measureLabels.attributes.noseBridge,
        words: true,
        sortValue: ({ face }) => noseBridges.indexOf(face.noseBridge),
        cell: ({ face }, { measureLabels }) => ({
            text: wordsFor(measureLabels.noseBridges, face.noseBridge),
            className: 'text-cell',
            hint: wordsFor(measureLabels.noseBridgeHints, face.noseBridge),
        }),
    },
    tuning: {
        label: ({ measureLabels }) => measureLabels.attributes.tuning,
        words: true,
        sortValue: (submission, { measureLabels }) => wordsFor(measureLabels.tunings, tuningOf(submission)),
        cell: (submission, { measureLabels }, tuningDetails) => ({
            text: wordsFor(measureLabels.tunings, tuningOf(submission)),
            className: tuningDetails ? 'text-cell long-text' : 'text-cell',
            details: tuningDetails && submission.tuning.details !== '' ? submission.tuning.details : undefined,
        }),
    },
    gaze: {
        label: ({ measureLabels }) => measureLabels.attributes.gaze,
        words: true,
        sortValue: ({ gaze }, { measureLabels }) => wordsFor(measureLabels.gazes, gaze),
        cell: ({ gaze }, { measureLabels }) => ({ text: wordsFor(measureLabels.gazes, gaze), className: 'text-cell' }),
    },
    background: {
        label: ({ measureLabels }) => measureLabels.attributes.background,
        words: true,
        sortValue: ({ background }, { measureLabels }) => (background === 'unknown' ? undefined : wordsFor(measureLabels.backgrounds, background)),
        cell: ({ background }, { measureLabels }) => ({
            text: background === 'unknown' ? missingValue : wordsFor(measureLabels.backgrounds, background),
            className: 'text-cell',
        }),
    },
    ipd: {
        label: ({ measureList }) => measureList.columns.ipd,
        words: false,
        sortValue: ({ ipd }) => ipd ?? undefined,
        cell: ({ ipd }, { measureList }) => ({ text: ipd === null ? missingValue : measureList.ipd({ ipd }) }),
    },
} as const satisfies Record<string, AttributeColumn>

type AttributeColumnId = keyof typeof attributeColumns

const attributeColumnsInOrder = Object.entries(attributeColumns) as [AttributeColumnId, AttributeColumn][]

/** The face fit, tuning, gaze, background and IPD columns of rows whose measure `submissionOf` gives, in table order. */
export const attributeColumnsOf = <Row>(submissionOf: (row: Row) => Submission, words: AttributeWords): MeasureListSortColumn<Row>[] =>
    attributeColumnsInOrder.map(([id, column]) => ({
        id,
        label: column.label(words),
        words: column.words,
        value: (row) => column.sortValue(submissionOf(row), words),
    }))

/**
 * A measure's cells under the attribute columns, in table order: face fit with its hint on hover,
 * tuning, gaze, background and lens IPD. Without `tuningDetails`, for a list that shows the measurer's own
 * tuning details elsewhere, the tuning cell leaves them out.
 */
export const attributeCellsOf = (submission: Submission, words: AttributeWords, tuningDetails: boolean): AttributeCell[] =>
    attributeColumnsInOrder.map(([id, column]) => ({ id, ...column.cell(submission, words, tuningDetails) }))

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
