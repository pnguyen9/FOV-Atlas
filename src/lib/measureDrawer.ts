/** Drawing one frame of the measure in the headset: the dot and line, the targets, the pointers and the message. */

import type { AnswerMode } from './answerTargets.ts'
import { quaternionOf, type Quaternion } from './headFrame.ts'
import { highlightOf, noPressArrived, type FlowState } from './measureFlow.ts'
import { messageCorners, type MeasureScene } from './measureScene.ts'
import { currentProbe } from './measureSession.ts'
import { relativeOrientation } from './renderedViews.ts'
import { clipMatrix, type SceneRenderer } from './sceneRenderer.ts'
import type { MeasureEnvironment, TextPicture, XrLayerLike, XrViewLike } from './xrSession.ts'

/** What the headset shows above the dot before the questions start, line by line. */
export type HeadsetMessageName = AnswerMode | 'no-press'
export type HeadsetText = Readonly<Record<HeadsetMessageName, readonly string[]>>

/** A message's picture, and the rectangle it is laid on. */
export interface MessagePicture {
    readonly picture: TextPicture
    readonly corners: Float32Array
}

/** The picture of each message, made the first time it is asked for and kept, a message the browser can't draw included. */
export function createMessagePictures(
    textPicture: MeasureEnvironment['textPicture'],
    text: HeadsetText,
): (name: HeadsetMessageName) => MessagePicture | null {
    const textLines = (name: HeadsetMessageName): readonly string[] => {
        switch (name) {
            case 'head':
                return text.head
            case 'controller':
                return text.controller
            case 'no-press':
                return text['no-press']
        }
    }
    const pictures = new Map<HeadsetMessageName, MessagePicture | null>()

    return (name) => {
        if (!pictures.has(name)) {
            const picture = textPicture(textLines(name))

            pictures.set(name, picture === null ? null : { picture, corners: messageCorners(picture.aspect) })
        }
        return pictures.get(name) ?? null
    }
}

/**
 * The clip matrix of what stays in front of one view's eye, kept while the view's projection and
 * its turn from the head stay the same, which they usually do for a whole session.
 */
interface HeadMatrix {
    readonly projection: Float32Array
    offset: Quaternion | null
    readonly matrix: Float32Array
}

/** Below this, a change in a view's turn from the head is rounding in the pose arithmetic, far below a pixel. */
const offsetTolerance = 1e-6

const sameOffset = (first: Quaternion, second: Quaternion): boolean =>
    Math.abs(first.scalar - second.scalar) <= offsetTolerance &&
    Math.abs(first.vector.right - second.vector.right) <= offsetTolerance &&
    Math.abs(first.vector.up - second.vector.up) <= offsetTolerance &&
    Math.abs(first.vector.back - second.vector.back) <= offsetTolerance

const matrixSide = 4

function sameProjection(held: Float32Array, projection: ArrayLike<number>): boolean {
    for (let column = 0; column < matrixSide; column += 1) {
        for (let row = 0; row < matrixSide; row += 1) {
            if (held[column * matrixSide + row] !== projection[column * matrixSide + row]) return false
        }
    }
    return true
}

function headMatrixOf(held: Map<string, HeadMatrix>, view: XrViewLike, offset: Quaternion): Float32Array {
    const cached = held.get(view.eye) ?? { projection: new Float32Array(16), offset: null, matrix: new Float32Array(16) }

    held.set(view.eye, cached)

    if (cached.offset === null || !sameOffset(cached.offset, offset) || !sameProjection(cached.projection, view.projectionMatrix)) {
        clipMatrix(view.projectionMatrix, offset, cached.matrix)
        cached.projection.set(view.projectionMatrix)
        cached.offset = offset
    }
    return cached.matrix
}

/**
 * Draws a frame on the layer: `head` is the head's rotation in the room, and `rays` those of the
 * hand-held controllers to show as pointers.
 */
export type MeasureDraw = (flow: FlowState, head: Quaternion, views: readonly XrViewLike[], rays: readonly Quaternion[]) => void

/** Draws the scene for each view of a frame, keeping its matrices between frames. */
export function createMeasureDrawer(
    renderer: SceneRenderer,
    layer: XrLayerLike,
    scene: MeasureScene,
    pictureOf: (name: HeadsetMessageName) => MessagePicture | null,
): MeasureDraw {
    const headMatrices = new Map<string, HeadMatrix>()
    const roomMatrix = new Float32Array(16)
    /** Reused for every controller: the renderer reads it as soon as it draws. */
    const pointerMatrix = new Float32Array(16)

    return (flow, head, views, rays) => {
        renderer.clear(layer.framebuffer, layer.framebufferWidth, layer.framebufferHeight)
        const probe = flow.stage === 'asking' ? currentProbe(flow.progress) : null

        scene.showProbe(probe)
        scene.showHighlight(highlightOf(flow, rays))
        const message = flow.stage === 'ready' ? pictureOf(noPressArrived(flow) ? 'no-press' : flow.mode) : null

        for (const view of views) {
            const viewport = layer.getViewport(view)

            // Before the questions both eyes see the dot; once asking, only the eye being measured.
            if (viewport === null || viewport === undefined || (probe !== null && view.eye !== probe.eye)) continue
            const viewOrientation = quaternionOf(view.transform.orientation)
            const headMatrix = headMatrixOf(headMatrices, view, relativeOrientation(head, viewOrientation))

            clipMatrix(view.projectionMatrix, viewOrientation, roomMatrix)
            renderer.draw(viewport, headMatrix, scene.head)
            renderer.draw(viewport, roomMatrix, scene.room)
            renderer.draw(viewport, roomMatrix, scene.fill)

            for (const ray of rays) {
                clipMatrix(view.projectionMatrix, relativeOrientation(ray, viewOrientation), pointerMatrix)
                renderer.draw(viewport, pointerMatrix, scene.pointer)
            }

            if (message !== null) renderer.drawPicture(viewport, headMatrix, message.picture.image, message.corners)
        }
    }
}
