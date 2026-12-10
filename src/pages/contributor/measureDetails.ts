/**
 * What a contributor's table shows of a measure on demand, beside its columns: the text the
 * measurer wrote about their tuning, facial interface and measure, and the name the measuring tool
 * gave the headset when it differs from the catalogue's. All of it comes from the sender and is
 * shown as text, as it was sent.
 */

import type { Messages } from '../../i18n/messages.ts'
import type { Submission } from '../../lib/submission.ts'

export type MeasureDetailField = 'tuningDetails' | 'reportedHeadset' | 'facialInterface' | 'note'

export interface MeasureDetail {
    readonly field: MeasureDetailField
    readonly label: string
    readonly text: string
}

export type MeasureDetailWords = Pick<Messages, 'addMeasure' | 'contributor'>

/**
 * The measure's details in the form's order, `headset` being the catalogue's name of its headset.
 * A field left empty is left out, so a measure may have none.
 */
export function measureDetailsOf(submission: Submission, headset: string, { addMeasure, contributor }: MeasureDetailWords): MeasureDetail[] {
    const labels = addMeasure.review.labels
    const reportedHeadset = submission.reportedHeadset.trim()
    const details: readonly MeasureDetail[] = [
        { field: 'tuningDetails', label: labels.tuningDetails, text: submission.tuning.details.trim() },
        {
            field: 'reportedHeadset',
            label: contributor.details.reportedHeadset,
            text: reportedHeadset.toLowerCase() === headset.toLowerCase() ? '' : reportedHeadset,
        },
        { field: 'facialInterface', label: labels.facialInterface, text: submission.facialInterface.trim() },
        { field: 'note', label: labels.note, text: submission.note.trim() },
    ]

    return details.filter((detail) => detail.text !== '')
}
