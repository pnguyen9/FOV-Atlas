/**
 * The rendered field of view: what the headset a measure was taken with reports it draws, the
 * most anyone could see with it. Each measure is only ever set against its own headset's report,
 * in its own tool's convention.
 *
 * Only FOV Atlas reads each eye's edges, so only its measures get an outline of their own on the
 * radar. A VR Headset Picker link carries per-eye and both-eye totals, which the figures compare
 * (see `figuresOf` in `figures.ts`). On the radar, groups of FOV Atlas, VR Headset
 * Picker and TestHMD measures are outlined with their model's averaged pictures
 * (`renderedAverage.ts`). WIMFOV has its own standard and gets none.
 *
 * The corner mask some headsets apply hides corners, never these edges, so the outline is that of
 * the full picture.
 */

import type { EdgeAngles } from './flatPicture.ts'
import { readsOwnEdges, type Submission } from './submission.ts'

/** Both eyes' edges and how far each eye's picture is turned outward. */
export interface RenderedFrame {
    readonly left: EdgeAngles
    readonly right: EdgeAngles
    readonly turn: number
}

export function renderedFrameOf({ ceiling }: Pick<Submission, 'ceiling'>): RenderedFrame | undefined {
    return ceiling.source === 'measured' ? { left: ceiling.left, right: ceiling.right, turn: ceiling.canting } : undefined
}

/** What the list of measures says of a measure's corner mask. */
export type CornerMaskReport = 'detected' | 'not-reported' | 'unknown'

/** A tool that reads its headset's edges reports the corner mask it finds; the other tools can't know it. */
export function cornerMaskReportOf(submission: Submission): CornerMaskReport {
    if (submission.cornerMask === 'on') return 'detected'
    return readsOwnEdges(submission.tool) ? 'not-reported' : 'unknown'
}
