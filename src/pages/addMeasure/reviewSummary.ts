/** The review step's summary: each question the form answered, with its answer in the visitor's words. */

import { wordsFor, type Messages } from '../../i18n/messages.ts'
import { headsetName, otherHeadset } from '../../lib/headsets.ts'
import type { MeasureDraft } from '../../lib/measureDraft.ts'
import { toolNameOf } from '../../lib/submission.ts'

export type SummaryField =
    | 'tool'
    | 'headset'
    | 'eyeDepth'
    | 'noseBridge'
    | 'physicallyModded'
    | 'driverTuned'
    | 'tuningDetails'
    | 'gaze'
    | 'background'
    | 'ipd'
    | 'facialInterface'
    | 'note'

export interface SummaryRow {
    readonly field: SummaryField
    /** The answer's name in the summary. */
    readonly label: string
    readonly answer: string
}

/** The groups of messages the summary words its answers with. */
type SummaryWords = Pick<Messages, 'addMeasure' | 'measureLabels'>

/** The answered questions in the form's order; an empty answer leaves its question out. */
export function summaryRows(messages: SummaryWords, draft: MeasureDraft): SummaryRow[] {
    const words = messages.addMeasure.review
    const own = words.labels
    const labels = messages.measureLabels
    const { attributes } = labels
    const yesNo = (value: boolean): string => (value ? words.yes : words.no)
    const ipd = draft.ipd.trim()
    const background = draft.atlasMeasure?.background ?? draft.saved?.background ?? 'unknown'
    const rows: readonly SummaryRow[] = [
        { field: 'tool', label: own.tool, answer: draft.tool === null ? '' : toolNameOf(draft.tool) },
        {
            field: 'headset',
            label: own.headset,
            answer: draft.headset === otherHeadset ? words.unlistedHeadset({ headset: headsetName(draft) }) : headsetName(draft),
        },
        { field: 'eyeDepth', label: attributes.eyeDepth, answer: draft.eyeDepth === null ? '' : wordsFor(labels.eyeDepths, draft.eyeDepth) },
        { field: 'noseBridge', label: attributes.noseBridge, answer: draft.noseBridge === null ? '' : wordsFor(labels.noseBridges, draft.noseBridge) },
        { field: 'physicallyModded', label: attributes.physicallyModded, answer: yesNo(draft.physicallyModded) },
        { field: 'driverTuned', label: attributes.driverTuned, answer: yesNo(draft.driverTuned) },
        { field: 'tuningDetails', label: own.tuningDetails, answer: draft.tuningDetails.trim() },
        { field: 'gaze', label: attributes.gaze, answer: draft.gaze === null ? '' : wordsFor(labels.gazes, draft.gaze) },
        { field: 'background', label: attributes.background, answer: background === 'unknown' ? '' : wordsFor(labels.backgrounds, background) },
        { field: 'ipd', label: own.ipd, answer: ipd === '' ? '' : words.ipd({ ipd }) },
        { field: 'facialInterface', label: own.facialInterface, answer: draft.facialInterface.trim() },
        { field: 'note', label: own.note, answer: draft.note.trim() },
    ]

    return rows.filter((row) => row.answer !== '')
}
