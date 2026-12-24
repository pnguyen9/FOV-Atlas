/**
 * The measure from the wearer's side, frame by frame: starting, then answering one question after
 * another in the chosen answer mode. A plain value changed only by what each frame brings (where
 * the head points, the trigger pulls since the last frame), so it is the same on every headset.
 *
 * Nothing answers before the wearer selects Start, and the Yes and No targets are placed from
 * where the head faces at that moment, never from the first frame, when the headset may still lie
 * on a desk. In controller mode, a wearer whose trigger pulls never reach the page is offered a
 * target that switches to answering with the head, from inside the headset. The background's
 * targets hang beside the others the whole time and answer nothing.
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
import { yawOf, yawOfDirection, type Pose, type Quaternion } from './headFrame.ts'
import {
    afterAnswer,
    backgroundTargets,
    nextBackground,
    startingBackground,
    stillToggled,
    type BackgroundState,
} from './measureBackground.ts'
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
    /**
     * The targets hanging in the room: Start, or the offer to switch to head pointing; then Yes, No
     * and, once there is an answer to undo, Back. The background's come last.
     */
    readonly targets: readonly AnswerTarget[]
    /** Every answer target, placed at Start, Back included. */
    readonly answerSet: readonly AnswerTarget[]
    /** Which way the wearer faced when the targets shown were placed, in degrees toward the left. */
    readonly facing: number
    readonly background: BackgroundState
    /** Whether any trigger pull has reached the page. */
    readonly pressArrived: boolean
    /** Time spent before starting with no trigger pull arriving, in seconds. */
    readonly waitedSeconds: number
}

export function startFlow(progress: MeasureProgress, mode: AnswerMode): FlowState {
    return {
        progress,
        mode,
        stage: 'ready',
        worn: notWorn,
        hold: restingHold,
        targets: [],
        answerSet: [],
        facing: 0,
        background: startingBackground,
        pressArrived: false,
        waitedSeconds: 0,
    }
}

export interface FrameInput {
    /** The head's place and rotation in the room. */
    readonly head: Pose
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

/** The answer targets to show: Back only once there is an answer to undo. */
function withShownTargets(state: FlowState): FlowState {
    const canGoBack = state.progress.history.length > 0
    const shown = state.answerSet.filter((target) => target.action !== 'back' || canGoBack)

    return withTargets(state, shown)
}

const sameTarget = (first: AnswerTarget, second: AnswerTarget | undefined): boolean =>
    first === second ||
    (first.action === second?.action &&
        first.ticked === second.ticked &&
        first.direction.right === second.direction.right &&
        first.direction.up === second.direction.up &&
        first.direction.back === second.direction.back)

/** The state showing `main` and, beside any, the background's targets; the current list is kept when nothing in it changes. */
function withTargets(state: FlowState, main: readonly AnswerTarget[]): FlowState {
    const targets = main.length === 0 ? [] : [...main, ...backgroundTargets(state.background, state.facing)]
    const same = targets.length === state.targets.length && targets.every((target, targetIndex) => sameTarget(target, state.targets.at(targetIndex)))

    return same ? state : { ...state, targets }
}

/** Shows the one target the wearer starts from, and the background's around the way it hangs. */
const withLoneTarget = (state: FlowState, target: AnswerTarget): FlowState =>
    withTargets({ ...state, facing: yawOfDirection(target.direction) }, [target])

/** The questions start: the targets, and any scene, are placed anew from where the head is and faces. */
function begin(state: FlowState, head: Pose): FlowState {
    const facing = yawOf(head.orientation)

    return withShownTargets({
        ...state,
        stage: 'asking',
        answerSet: answerTargets(head.orientation),
        facing,
        background: { ...state.background, anchor: { facing, position: head.position } },
        targets: [],
        hold: restingHold,
    })
}

/** The state after the background's targets among `chosen`, if any. */
function withBackground(state: FlowState, chosen: readonly TargetAction[], head: Pose): FlowState {
    const background = chosen.reduce((shown, action) => {
        if (action === 'background') return nextBackground(shown, { facing: state.facing, position: head.position })
        return action === 'still' ? stillToggled(shown) : shown
    }, state.background)

    return background === state.background ? state : { ...state, background }
}

interface Selection {
    readonly hold: HoldState
    readonly chosen: readonly TargetAction[]
}

/** What this frame selects among the targets shown: by holding the head on one, or at once by a trigger pull. */
function select(state: FlowState, { head, deltaSeconds, pulls }: FrameInput, byHead: boolean): Selection {
    if (!byHead) return { hold: restingHold, chosen: pulledActions(pulls, state.targets) }
    const update = updateHold(state.hold, pointedAction(head.orientation, state.targets), deltaSeconds)

    return { hold: update.hold, chosen: update.chosen === null ? [] : [update.chosen] }
}

function getReady(state: FlowState, input: FrameInput): FlowState {
    const { head, deltaSeconds, pulls } = input
    const { orientation } = head
    const pressArrived = state.pressArrived || pulls.length > 0
    const waitedSeconds = pressArrived ? state.waitedSeconds : state.waitedSeconds + Math.max(0, deltaSeconds)
    const updated = { ...state, worn: updateWorn(state.worn, orientation), pressArrived, waitedSeconds }

    if (noPressArrived(updated)) {
        const shown = updated.targets.find((target) => target.action === 'head-pointing')
            ?? (facesLevel(orientation) ? headPointingTarget(orientation) : undefined)
        const offered = shown === undefined ? updated : withLoneTarget(updated, shown)
        const { hold, chosen } = select(offered, input, true)

        if (chosen.includes('head-pointing')) return begin({ ...offered, mode: 'head' }, head)
        return withBackground({ ...offered, hold }, chosen, head)
    }
    const shown = updated.targets.find((target) => target.action === 'start') ?? null
    const start = updated.worn.moved ? followingStartTarget(shown, orientation) : null
    const placed = start === null ? withTargets(updated, []) : withLoneTarget(updated, start)
    const { hold, chosen } = select(placed, input, placed.mode === 'head')

    if (chosen.includes('start') && facesLevel(orientation)) return begin(placed, head)
    return withBackground({ ...placed, hold }, chosen, head)
}

function answer(state: FlowState, command: Command): FlowState {
    if (command === 'back') return { ...state, progress: goBack(state.progress) }

    if (isFinished(state.progress)) return state
    return { ...state, progress: answerProbe(state.progress, command === 'yes'), background: afterAnswer(state.background) }
}

/** The flow after one frame the wearer could see. */
export function stepFlow(state: FlowState, input: FrameInput): FlowState {
    if (state.stage === 'ready') return getReady(state, input)
    const { hold, chosen } = select(state, input, state.mode === 'head')
    const answered = chosen.filter(isCommand).reduce(answer, state)

    return withShownTargets(withBackground({ ...answered, hold }, chosen, input.head))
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
