/**
 * The thin part of the measure that touches WebXR: listening to the session, reading each frame's
 * poses, views, controller rays and trigger pulls, and handing them on. Every decision is made by
 * the pure modules (`renderedViews.ts`, `measureFlow.ts`, `measureSession.ts`, `answerTargets.ts`,
 * `measureScene.ts`); opening the session (`xrSession.ts`), drawing (`measureDrawer.ts`) and
 * reporting progress (`measureProgress.ts`) sit beside this.
 */

import type { AnswerMode } from './answerTargets.ts'
import { quaternionOf, vectorOf, type Pose, type Quaternion } from './headFrame.ts'
import { createHeadsetScenes } from './headsetScene.ts'
import { recordedBackground } from './measureBackground.ts'
import { createMeasureDrawer, createMessagePictures, type HeadsetText } from './measureDrawer.ts'
import { startFlow, stepFlow, type FlowState } from './measureFlow.ts'
import { createProgressReporter, type MeasureUpdate } from './measureProgress.ts'
import { MeasureScene } from './measureScene.ts'
import { isComplete, isFinished, measureSteps, measuresOf, startMeasure, type AtlasMeasure, type DirectionChoice } from './measureSession.ts'
import { readRenderedViews, relativeOrientation, type RenderedReadResult } from './renderedViews.ts'
import { createSceneRenderer } from './sceneRenderer.ts'
import type { Ceiling, CornerMask } from './submission.ts'
import {
    openSession,
    type MeasureEnvironment,
    type XrFrameLike,
    type XrInputSourceLike,
    type XrSessionLike,
    type XrSystemLike,
    type XrViewerPoseLike,
} from './xrSession.ts'

export type Availability = 'available' | 'no-webxr' | 'no-headset'

/** Whether this browser can open a headset session; a browser that refuses to say counts as having none. */
export async function measureAvailability(xr: XrSystemLike | undefined): Promise<Availability> {
    if (xr === undefined) return 'no-webxr'

    try {
        return (await xr.isSessionSupported('immersive-vr')) ? 'available' : 'no-headset'
    } catch {
        return 'no-headset'
    }
}

/** The input source a `select` event (a trigger pull) came from, or null for an event carrying none. */
export function selectingSource(event: unknown): XrInputSourceLike | null {
    if (typeof event !== 'object' || event === null || !('inputSource' in event)) return null
    const { inputSource } = event

    return typeof inputSource === 'object' && inputSource !== null && 'targetRaySpace' in inputSource ? (inputSource as XrInputSourceLike) : null
}

/**
 * Whether a `visibilitymaskchange` event carries a mask: a list of triangles hiding part of an
 * eye's picture. An event with no triangles means nothing is hidden.
 */
export function reportsCornerMask(event: unknown): boolean {
    if (typeof event !== 'object' || event === null || !('indices' in event)) return false
    const { indices } = event

    return typeof indices === 'object' && indices !== null && 'length' in indices && typeof indices.length === 'number' && indices.length >= 3
}

export type MeasureFailure =
    | 'session-refused'
    | 'renderer-unavailable'
    /** A required direction's answers never settled. */
    | 'edges-unsettled'
    | Extract<RenderedReadResult, { ok: false }>['error']

export type MeasureOutcome =
    | { readonly kind: 'measured'; readonly measure: AtlasMeasure }
    | { readonly kind: 'stopped' }
    | { readonly kind: 'failed'; readonly reason: MeasureFailure }

export interface MeasureListener {
    progress(update: MeasureUpdate): void
    finished(outcome: MeasureOutcome): void
}

export interface MeasureHandle {
    /** Ends the session; a measure not finished yet is dropped. */
    stop(): void
}

export interface MeasureOptions {
    readonly choice: DirectionChoice
    readonly mode: AnswerMode
    readonly text: HeadsetText
}

/** A long pause between frames (the headset taken off) must not count as holding a target. */
const longestFrameSeconds = 0.1

interface Running {
    flow: FlowState
    ceiling: Ceiling
    lastTime: number | null
}

/** Opens the headset session and runs the measure; the listener hears how it goes and how it ends. */
export async function runMeasure(
    environment: MeasureEnvironment,
    { choice, mode, text }: MeasureOptions,
    listener: MeasureListener,
): Promise<MeasureHandle | null> {
    const renderer = createSceneRenderer(environment.gl)

    if (renderer === null) {
        listener.finished({ kind: 'failed', reason: 'renderer-unavailable' })
        return null
    }

    let granted: XrSessionLike | null = null
    let ended = false
    // Read through a function: the session's end event can set it while setup awaits.
    const isEnded = (): boolean => ended
    let cornerMask: CornerMask = 'unknown'
    /** The sources of the trigger pulls since the last frame; their rays are read on the next frame. */
    const pulledSources: XrInputSourceLike[] = []
    const finish = (outcome: MeasureOutcome): void => {
        if (ended) return
        ended = true
        renderer.dispose()
        listener.finished(outcome)
        granted?.end().catch(() => undefined)
    }
    const opening = await openSession(environment, (session) => {
        granted = session
        session.addEventListener('end', () => {
            finish({ kind: 'stopped' })
        })
        session.addEventListener('visibilitymaskchange', (event) => {
            if (reportsCornerMask(event)) cornerMask = 'on'
        })
        session.addEventListener('select', (event) => {
            const source = selectingSource(event)

            if (source !== null) pulledSources.push(source)
        })
    })

    if (!opening.ok) {
        finish({ kind: 'failed', reason: 'session-refused' })
        return null
    }

    if (isEnded()) return null

    const { session, layer, space } = opening
    const scene = new MeasureScene()
    const drawFrame = createMeasureDrawer(
        renderer,
        layer,
        scene,
        createMessagePictures((lines) => environment.textPicture(lines), text),
        createHeadsetScenes({ picture: (path) => environment.picture(path), file: (path) => environment.file(path) }),
    )
    const report = createProgressReporter((update) => {
        listener.progress(update)
    })
    let running: Running | null = null

    const start = (head: Quaternion, pose: XrViewerPoseLike): Running | null => {
        const read = readRenderedViews(
            pose.views.map((view) => ({
                eye: view.eye,
                projectionMatrix: view.projectionMatrix,
                orientation: relativeOrientation(head, quaternionOf(view.transform.orientation)),
            })),
        )

        if (!read.ok) {
            finish({ kind: 'failed', reason: read.error })
            return null
        }
        const flow = startFlow(startMeasure(measureSteps(choice, { left: read.left, right: read.right })), mode)

        report(flow)
        return { flow, ceiling: read.ceiling, lastTime: null }
    }

    const rayOf = (frame: XrFrameLike, source: XrInputSourceLike): Quaternion | null => {
        const pose = frame.getPose(source.targetRaySpace, space)

        return pose === null || pose === undefined ? null : quaternionOf(pose.transform.orientation)
    }

    const step = (state: Running, head: Pose, time: number, frame: XrFrameLike): void => {
        const deltaSeconds = state.lastTime === null ? 0 : Math.min(longestFrameSeconds, Math.max(0, (time - state.lastTime) / 1000))

        state.lastTime = time
        const pulls = pulledSources.map((source) => rayOf(frame, source))

        pulledSources.length = 0
        const before = state.flow

        // Pulls made while the headset doesn't show the page are dropped: the wearer can't see what they select.
        if (session.visibilityState === 'visible') state.flow = stepFlow(before, { head, deltaSeconds, pulls })

        if (state.flow.targets !== before.targets) scene.placeTargets(state.flow.targets)
        report(state.flow)
    }

    /** The rays of the hand-held controllers, while answering with them. */
    const controllerRays = (frame: XrFrameLike, flow: FlowState): Quaternion[] => {
        if (flow.mode === 'head') return []
        const rays: Quaternion[] = []

        for (const source of session.inputSources) {
            const ray = source.targetRayMode === 'tracked-pointer' ? rayOf(frame, source) : null

            if (ray !== null) rays.push(ray)
        }
        return rays
    }

    const finishMeasure = (state: Running): void => {
        const results = measuresOf(state.flow.progress)

        if (results === null) return

        if (!isComplete(results)) {
            finish({ kind: 'failed', reason: 'edges-unsettled' })
            return
        }
        finish({ kind: 'measured', measure: { ...results, ceiling: state.ceiling, cornerMask, background: recordedBackground(state.flow.background) } })
    }

    const onFrame = (time: number, frame: XrFrameLike): void => {
        if (ended) return
        session.requestAnimationFrame(onFrame)
        const pose = frame.getViewerPose(space)

        if (pose === null || pose === undefined) return
        const head: Pose = { orientation: quaternionOf(pose.transform.orientation), position: vectorOf(pose.transform.position) }

        running ??= start(head.orientation, pose)

        if (running === null) return
        step(running, head, time, frame)

        if (isFinished(running.flow.progress)) {
            finishMeasure(running)
            return
        }
        drawFrame(running.flow, head, pose.views, controllerRays(frame, running.flow))
    }

    session.requestAnimationFrame(onFrame)

    return {
        stop() {
            finish({ kind: 'stopped' })
        },
    }
}
