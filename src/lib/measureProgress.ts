/** What the page hears of a measure under way, once per change worth showing. */

import type { AnswerMode } from './answerTargets.ts'
import { noPressArrived, type FlowState, type Stage } from './measureFlow.ts'
import { currentProbe, progressCount } from './measureSession.ts'
import type { Eye } from './submission.ts'

export interface MeasureUpdate {
    readonly stage: Stage
    /** The answer mode in use, which the wearer may switch to head pointing from inside the headset. */
    readonly mode: AnswerMode
    readonly done: number
    readonly total: number
    readonly eye: Eye | null
    /** True once a while has passed in controller mode with no trigger pull reaching the page. */
    readonly noPressArrived: boolean
}

const sameShown = (previous: FlowState, flow: FlowState): boolean =>
    previous.progress === flow.progress &&
    previous.stage === flow.stage &&
    previous.mode === flow.mode &&
    noPressArrived(previous) === noPressArrived(flow)

/**
 * Takes the flow on every frame and tells `progress` about every answer and every change of
 * stage, mode or hint; a frame that changes none of them is not reported.
 */
export function createProgressReporter(progress: (update: MeasureUpdate) => void): (flow: FlowState) => void {
    let reported: FlowState | null = null

    return (flow) => {
        const previous = reported

        reported = flow

        if (previous !== null && sameShown(previous, flow)) return
        progress({
            stage: flow.stage,
            mode: flow.mode,
            ...progressCount(flow.progress),
            eye: flow.stage === 'asking' ? (currentProbe(flow.progress)?.eye ?? null) : null,
            noPressArrived: noPressArrived(flow),
        })
    }
}
