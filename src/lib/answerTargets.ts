/**
 * How the wearer answers in the headset, in the way chosen before starting. Either way the same
 * targets hang in the room: a Start target first, then a Yes and a No target below where the
 * wearer faced when starting, and a smaller Back target further down between them, which undoes
 * the last answer once there is one. As small and as low as Back, one target to the right picks
 * the background and, over a scene, one to the left keeps it still (`measureBackground.ts`). Before
 * the questions start, one in Back's place leaves the scene alone in view.
 *
 * - head: the wearer turns their head toward a target and holds it there until its ring fills.
 *   WebXR reports where the head points, not where the eyes look, so the head's straight-ahead
 *   direction does the pointing. After each selection the targets wait until the head has left
 *   them, so holding still never selects twice.
 * - controller: the wearer points the controller's ray at a target and pulls the trigger, which
 *   selects it at once; each pull selects once.
 *
 * The Start target appears only once the head has moved, and is placed below where the head
 * faces then, so a headset lying on a desk never starts.
 */

import { angleBetween, pitchOf, rotate, straightAhead, yawOf, yawOfDirection, yawPitchDirection, type Quaternion, type Vector3 } from './headFrame.ts'

export const answerModes = ['head', 'controller'] as const
export type AnswerMode = (typeof answerModes)[number]

export type Choice = 'yes' | 'no'
export type Command = Choice | 'back'
/**
 * What a target selects: starting the questions, an answer, going back one answer, switching to
 * answering with the head, the next background, keeping the scene still, or leaving it alone in
 * view and bringing the rest back.
 */
export type TargetAction = Command | 'start' | 'head-pointing' | 'background' | 'still' | 'bare'

export const isCommand = (action: TargetAction): action is Command => action === 'yes' || action === 'no' || action === 'back'

export interface AnswerTarget {
    readonly action: TargetAction
    /** Where the target hangs, in the room's frame. */
    readonly direction: Vector3
    /** How close to its centre the head or the ray has to point, in degrees; its ring is drawn there. */
    readonly radius: number
    /** For a target that is a box to tick: whether it is ticked. */
    readonly ticked?: boolean
    /** Whether it is drawn small and dim, to leave the scene in view. */
    readonly faint?: boolean
}

export const targetLayout = {
    /** Sideways from where the wearer faced, Yes to the left and No to the right. */
    sideways: 14,
    /** Below where the wearer faced. */
    below: 20,
    /** How close to a target's centre the head or the ray has to point. */
    radius: 6,
    /** Below where the wearer faced, for the Back target: well apart from Yes and No. */
    backBelow: 33,
    /** The Back target is smaller, so it reads as the lesser choice. */
    backRadius: 4,
    /** How long the head has to stay on a target. */
    holdSeconds: 1,
} as const

/** The Yes, No and Back targets, placed from the head's rotation when ready; only its turn to the side counts. */
export function answerTargets(readyHead: Quaternion): AnswerTarget[] {
    const facing = yawOf(readyHead)

    return [
        { action: 'yes', direction: yawPitchDirection(facing + targetLayout.sideways, -targetLayout.below), radius: targetLayout.radius },
        { action: 'no', direction: yawPitchDirection(facing - targetLayout.sideways, -targetLayout.below), radius: targetLayout.radius },
        { action: 'back', direction: yawPitchDirection(facing, -targetLayout.backBelow), radius: targetLayout.backRadius },
    ]
}

type CornerAction = 'background' | 'still' | 'bare'

/** How far toward the left a corner target hangs, in degrees. */
function cornerSideways(action: CornerAction): number {
    switch (action) {
        case 'still':
            return targetLayout.sideways
        case 'bare':
            return 0
        case 'background':
            return -targetLayout.sideways
    }
}

/**
 * The background's targets, level with Back and as small: the next background to the right, the box
 * keeping it still to the left, and the one leaving the scene alone in view in Back's own place.
 */
export const cornerTarget = (action: CornerAction, facing: number): AnswerTarget => ({
    action,
    direction: yawPitchDirection(facing + cornerSideways(action), -targetLayout.backBelow),
    radius: targetLayout.backRadius,
})

/** A target straight below the way given, in degrees toward the left, between where Yes and No will hang. */
const belowFacing = (action: TargetAction, facing: number): AnswerTarget => ({
    action,
    direction: yawPitchDirection(facing, -targetLayout.below),
    radius: targetLayout.radius,
})

/** The target offering head pointing, straight below where the wearer faces. */
export const headPointingTarget = (head: Quaternion): AnswerTarget => belowFacing('head-pointing', yawOf(head))

/** The Start target, straight below the way given, in degrees toward the left. */
export const startTargetToward = (facing: number): AnswerTarget => belowFacing('start', facing)

/** The Start target, straight below where the wearer faces. */
export const startTarget = (head: Quaternion): AnswerTarget => startTargetToward(yawOf(head))

/** The target pointed at by the head, or by a controller's ray, given by its rotation in the room; if any. */
export function pointedAction(pointer: Quaternion, targets: readonly AnswerTarget[]): TargetAction | null {
    const pointing = rotate(pointer, straightAhead)

    return targets.find((target) => angleBetween(pointing, target.direction) <= target.radius)?.action ?? null
}

export interface HoldState {
    /** False right after a selection, until the head leaves every target. */
    readonly armed: boolean
    readonly action: TargetAction | null
    readonly heldSeconds: number
}

export const restingHold: HoldState = { armed: true, action: null, heldSeconds: 0 }

interface HoldUpdate {
    readonly hold: HoldState
    readonly chosen: TargetAction | null
}

/** The hold after `deltaSeconds` with the head on `pointed`. */
export function updateHold(hold: HoldState, pointed: TargetAction | null, deltaSeconds: number): HoldUpdate {
    if (pointed === null) return { hold: restingHold, chosen: null }

    if (!hold.armed) return { hold, chosen: null }
    const heldSeconds = (hold.action === pointed ? hold.heldSeconds : 0) + Math.max(0, deltaSeconds)

    // Frame times add up with rounding errors; a hold a hair short of the full time is full.
    if (heldSeconds >= targetLayout.holdSeconds - 1e-9) return { hold: { armed: false, action: null, heldSeconds: 0 }, chosen: pointed }
    return { hold: { armed: true, action: pointed, heldSeconds }, chosen: null }
}

/** How full a target's ring is, from 0 to 1. */
export const ringFill = (hold: HoldState, action: TargetAction): number =>
    hold.action === action ? Math.min(1, hold.heldSeconds / targetLayout.holdSeconds) : 0

export const startLayout = {
    /** How far the head has to move before the Start target appears, so a headset lying on a desk never starts. */
    wornDegrees: 3,
    /** Looking further up or down than this leaves no clear way the wearer faces, to place the targets by. */
    maximumPitch: 45,
    /** The Start target follows the wearer once they face this far to its side, in degrees. */
    followDegrees: 30,
} as const

/** Whether the head faces level enough to place the targets from. */
export const facesLevel = (head: Quaternion): boolean => Math.abs(pitchOf(head)) <= startLayout.maximumPitch

const yawGap = (first: number, second: number): number => Math.abs(((((first - second) % 360) + 540) % 360) - 180)

/**
 * The Start target for this frame: `current` while the wearer faces its way, otherwise one placed
 * anew below where they face, or `current` again while the head faces no clear way.
 */
export function followingStartTarget(current: AnswerTarget | null, head: Quaternion): AnswerTarget | null {
    if (!facesLevel(head)) return current

    if (current !== null && yawGap(yawOf(head), yawOfDirection(current.direction)) <= startLayout.followDegrees) return current
    return startTarget(head)
}

export interface WornState {
    /** Where the head pointed on the first frame. */
    readonly first: Vector3 | null
    readonly moved: boolean
}

export const notWorn: WornState = { first: null, moved: false }

/** Whether the head has moved since the first frame, after one more frame with the head at `head`. */
export function updateWorn(state: WornState, head: Quaternion): WornState {
    if (state.moved) return state
    const pointing = rotate(head, straightAhead)
    const first = state.first ?? pointing

    return { first, moved: angleBetween(first, pointing) >= startLayout.wornDegrees }
}

/** The targets selected by the trigger pulls since the last frame, each given by its ray's rotation, or null when the ray was lost. */
export const pulledActions = (rays: readonly (Quaternion | null)[], targets: readonly AnswerTarget[]): TargetAction[] =>
    rays.flatMap((ray) => {
        const action = ray === null ? null : pointedAction(ray, targets)

        return action === null ? [] : [action]
    })
