/** The review step's summary: each question the form answered, with its answer in the visitor's words. */

import { headsetName } from '../../components/headsetName.ts'
import { wordsFor, type Messages } from '../../i18n/messages.ts'
import { otherHeadset } from '../../lib/headsets.ts'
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
  | 'ipd'
  | 'facialInterface'
  | 'note'

export interface SummaryRow {
  readonly field: SummaryField
  readonly answer: string
}

/** The groups of messages the summary words its answers with. */
export type SummaryWords = Pick<Messages, 'addMeasure' | 'measureLabels'>

/** The answered questions in the form's order; an empty answer leaves its question out. */
export function summaryRows(messages: SummaryWords, draft: MeasureDraft): SummaryRow[] {
  const words = messages.addMeasure.review
  const labels = messages.measureLabels
  const yesNo = (value: boolean): string => (value ? words.yes : words.no)
  const ipd = draft.ipd.trim()
  const rows: readonly SummaryRow[] = [
    { field: 'tool', answer: draft.tool === null ? '' : toolNameOf(draft.tool) },
    { field: 'headset', answer: draft.headset === otherHeadset ? words.unlistedHeadset({ headset: headsetName(draft) }) : headsetName(draft) },
    { field: 'eyeDepth', answer: draft.eyeDepth === null ? '' : wordsFor(labels.eyeDepths, draft.eyeDepth) },
    { field: 'noseBridge', answer: draft.noseBridge === null ? '' : wordsFor(labels.noseBridges, draft.noseBridge) },
    { field: 'physicallyModded', answer: yesNo(draft.physicallyModded) },
    { field: 'driverTuned', answer: yesNo(draft.driverTuned) },
    { field: 'tuningDetails', answer: draft.tuningDetails.trim() },
    { field: 'gaze', answer: draft.gaze === null ? '' : wordsFor(labels.gazes, draft.gaze) },
    { field: 'ipd', answer: ipd === '' ? '' : words.ipd({ ipd }) },
    { field: 'facialInterface', answer: draft.facialInterface.trim() },
    { field: 'note', answer: draft.note.trim() },
  ]
  return rows.filter((row) => row.answer !== '')
}
