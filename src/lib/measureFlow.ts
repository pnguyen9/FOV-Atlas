/**
 * The measure from the wearer's side, frame by frame: starting, then answering one question after
 * another in the chosen answer mode. A plain value changed only by what each frame brings (where
 * the head points, the trigger pulls since the last frame), so it is the same on every headset.
 *
 * Nothing answers before the wearer selects Start, and the Yes and No targets are placed from
 * where the head faces at that moment, never from the first frame, when the headset may still lie
 * on a desk. In controller mode, a wearer whose trigger pulls never reach the page is offered a
 * target that switches to answering with the head, from inside the headset.
 */

import {
    answerTargets,
    facesLevel,
    followingStartTarget,
    headPointingTarget,
    isCommand,
    notWorn,
    pointedAction,
    pulledActions,
    restingHold,
    ringFill,
    updateHold,
    updateWorn,
    type AnswerMode,
    type AnswerTarget,
    type Command,
    type HoldState,
    type TargetAction,
    type WornState,
} from './answerTargets.ts'
import type { Quaternion } from './headFrame.ts'
import { answerProbe, goBack, isFinished, type MeasureProgress } from './measureSession.ts'

/** How long to wait for a first trigger pull before offering to answer with the head. */
export const noPressSeconds = 20

export type Stage = 'ready' | 'asking'

export interface FlowState {
    readonly progress: MeasureProgress
    readonly mode: AnswerMode
    readonly stage: Stage
    readonly worn: WornState
    readonly hold: HoldState
    /** The targets hanging in the room: Start, or the offer to switch to head pointing; then Yes, No and, once there is an answer to undo, Back. */
    readonly targets: readonly AnswerTarget[]
    /** Every answer target, placed at Start, Back included. */
    readonly answerSet: readonly AnswerTarget[]
    /** Whether any trigger pull has reached the page. */
    readonly pressArrived: boolean
    /** Time spent before starting with no trigger pull arriving, in seconds. */
    readonly waitedSeconds: number
}

export function startFlow(progress: MeasureProgress, mode: AnswerMode): FlowState {
    return { progress, mode, stage: 'ready', worn: notWorn, hold: restingHold, targets: [], answerSet: [], pressArrived: false, waitedSeconds: 0 }
}

export interface FrameInput {
    /** The head's rotation in the room. */
    readonly head: Quaternion
    readonly deltaSeconds: number
    /**
     * One entry per trigger pull since the last frame, in the order they came: the rotation of the
     * pulling controller's ray in the room, or null when its ray could not be read.
     */
    readonly pulls: readonly (Quaternion | null)[]
}

/** Whether to tell the wearer that no trigger pull has reached the page. */
export const noPressArrived = (state: FlowState): boolean =>
    state.mode !== 'head' && state.stage === 'ready' && !state.pressArrived && state.waitedSeconds >= noPressSeconds

/** The answer targets to show: Back only once there is an answer to undo. Unchanged targets keep their identity. */
function withShownTargets(state: FlowState): FlowState {
    const canGoBack = state.progress.history.length > 0
    const shown = state.answerSet.filter((target) => target.action !== 'back' || canGoBack)

    return withTargets(state, shown)
}

/** The state showing `targets`, keeping the current list when it holds the same targets. */
function withTargets(state: FlowState, targets: readonly AnswerTarget[]): FlowState {
    const same = targets.length === state.targets.length && targets.every((target, targetIndex) => target === state.targets.at(targetIndex))

    return same ? state : { ...state, targets }
}

function begin(state: FlowState, head: Quaternion): FlowState {
    return withShownTargets({ ...state, stage: 'asking', answerSet: answerTargets(head), targets: [], hold: restingHold })
}

interface Selection {
    readonly hold: HoldState
    readonly chosen: readonly TargetAction[]
}

/** What this frame selects among the targets shown: by holding the head on one, or at once by a trigger pull. */
function select(state: FlowState, { head, deltaSeconds, pulls }: FrameInput, byHead: boolean): Selection {
    if (!byHead) return { hold: restingHold, chosen: pulledActions(pulls, state.targets) }
    const update = updateHold(state.hold, pointedAction(head, state.targets), deltaSeconds)

    return { hold: update.hold, chosen: update.chosen === null ? [] : [update.chosen] }
}

function getReady(state: FlowState, input: FrameInput): FlowState {
    const { head, deltaSeconds, pulls } = input
    const pressArrived = state.pressArrived || pulls.length > 0
    const waitedSeconds = pressArrived ? state.waitedSeconds : state.waitedSeconds + Math.max(0, deltaSeconds)
    const updated = { ...state, worn: updateWorn(state.worn, head), pressArrived, waitedSeconds }

    if (noPressArrived(updated)) {
        const offered = updated.targets.some((target) => target.action === 'head-pointing') || !facesLevel(head)
            ? updated
            : withTargets(updated, [headPointingTarget(head)])
        const { hold, chosen } = select(offered, input, true)

        if (chosen.includes('head-pointing')) return begin({ ...offered, mode: 'head' }, head)
        return { ...offered, hold }
    }
    const shown = updated.targets.find((target) => target.action === 'start') ?? null
    const start = updated.worn.moved ? followingStartTarget(shown, head) : null
    const placed = withTargets(updated, start === null ? [] : [start])
    const { hold, chosen } = select(placed, input, placed.mode === 'head')

    if (chosen.includes('start') && facesLevel(head)) return begin(placed, head)
    return { ...placed, hold }
}

function answer(state: FlowState, command: Command): FlowState {
    if (command === 'back') return { ...state, progress: goBack(state.progress) }
    return isFinished(state.progress) ? state : { ...state, progress: answerProbe(state.progress, command === 'yes') }
}

/** The flow after one frame the wearer could see. */
export function stepFlow(state: FlowState, input: FrameInput): FlowState {
    if (state.stage === 'ready') return getReady(state, input)
    const { hold, chosen } = select(state, input, state.mode === 'head')
    const answered = chosen.filter(isCommand).reduce(answer, state)

    return withShownTargets({ ...answered, hold })
}

export interface Highlight {
    readonly action: TargetAction
    /** How full its ring is, from 0 to 1. */
    readonly fill: number
}

/**
 * The target whose ring to fill: the one the head is held on, filling up; otherwise, in
 * controller mode, the one a controller's ray points at, full, so the wearer sees what a pull
 * would select.
 */
export function highlightOf(state: FlowState, rays: readonly Quaternion[]): Highlight | null {
    const held = state.hold.action

    if (held !== null) return { action: held, fill: ringFill(state.hold, held) }

    if (state.mode === 'head') return null

    for (const ray of rays) {
        const action = pointedAction(ray, state.targets)

        if (action !== null) return { action, fill: 1 }
    }
    return null
}
