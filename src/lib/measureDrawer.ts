/** Drawing one frame of the measure in the headset: the scene behind, if any, the dot and line, the targets, the pointers and the message. */

import type { AnswerMode } from './answerTargets.ts'
import { added, conjugate, quaternionOf, rotate, scaled, vectorOf, yawQuaternion, type Pose, type Quaternion } from './headFrame.ts'
import type { HeadsetScene } from './headsetScene.ts'
import type { BackgroundState } from './measureBackground.ts'
import { highlightOf, noPressArrived, type FlowState } from './measureFlow.ts'
import { messageCorners, messageSpots, type MeasureScene } from './measureScene.ts'
import { currentProbe } from './measureSession.ts'
import { relativeOrientation } from './renderedViews.ts'
import type { SceneName } from './scene.ts'
import { clipMatrix, placeMatrix, type PictureSurface, type SceneRenderer, type Viewport } from './sceneRenderer.ts'
import type { MeasureEnvironment, XrLayerLike, XrViewLike } from './xrSession.ts'

/** What the headset shows above the dot before the questions start, line by line. */
export type HeadsetMessageName = AnswerMode | 'no-press'
export type HeadsetText = Readonly<Record<HeadsetMessageName, readonly string[]>>

/** The picture of each message on its rectangle, made the first time it is asked for and kept, a message the browser can't draw included. */
export function createMessagePictures(
    textPicture: MeasureEnvironment['textPicture'],
    text: HeadsetText,
): (name: HeadsetMessageName) => PictureSurface | null {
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
    const pictures = new Map<HeadsetMessageName, PictureSurface | null>()

    return (name) => {
        if (!pictures.has(name)) {
            const picture = textPicture(textLines(name))

            pictures.set(name, picture === null ? null : { picture: picture.image, corners: messageCorners(picture.aspect), spots: messageSpots })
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

/** The frame a scene is drawn in: the room's, turned and moved to where it was placed, or the head's own when kept still. */
const sceneFrame = ({ still, anchor }: BackgroundState, head: Pose): Pose =>
    still ? head : { orientation: yawQuaternion(anchor.facing), position: anchor.position }

/** Draws a scene for one view, over the black the layer was cleared to. */
function createSceneDrawer(renderer: SceneRenderer): (viewport: Viewport, view: XrViewLike, frame: Pose, scene: HeadsetScene) => void {
    /** Reused for every view: the renderer reads them as soon as it draws. */
    const directionMatrix = new Float32Array(16)
    const solidMatrix = new Float32Array(16)

    return (viewport, view, frame, scene) => {
        const orientation = relativeOrientation(frame.orientation, quaternionOf(view.transform.orientation))
        const panorama = scene.panorama()

        clipMatrix(view.projectionMatrix, orientation, directionMatrix)

        if (panorama === null) renderer.draw(viewport, directionMatrix, scene.sky)
        else renderer.drawPicture(viewport, directionMatrix, panorama)

        const model = scene.model()

        if (scene.solid === null && model === null) return
        const eye = rotate(conjugate(frame.orientation), added(vectorOf(view.transform.position), scaled(frame.position, -1)))

        placeMatrix(view.projectionMatrix, orientation, eye, solidMatrix)

        if (scene.solid !== null) renderer.draw(viewport, solidMatrix, scene.solid)

        if (model === null) return
        renderer.drawModel(viewport, solidMatrix, model.surroundings)
        renderer.hideBehind(true)
        renderer.drawModel(viewport, solidMatrix, model.body)
        renderer.drawPicture(viewport, solidMatrix, model.details)
        renderer.hideBehind(false)
    }
}

/**
 * Draws a frame on the layer: `head` is the head's place and rotation in the room, and `rays` those of the
 * hand-held controllers to show as pointers.
 */
export type MeasureDraw = (flow: FlowState, head: Pose, views: readonly XrViewLike[], rays: readonly Quaternion[]) => void

/** The message to show, if any: how to start leaves the view once a scene is there to look at. */
function messageOf(flow: FlowState): HeadsetMessageName | null {
    if (flow.stage !== 'ready') return null

    if (noPressArrived(flow)) return 'no-press'
    return flow.background.choice === 'black' ? flow.mode : null
}

/** Draws the scene for each view of a frame, keeping its matrices between frames. */
export function createMeasureDrawer(
    renderer: SceneRenderer,
    layer: XrLayerLike,
    scene: MeasureScene,
    pictureOf: (name: HeadsetMessageName) => PictureSurface | null,
    sceneNamed: (name: SceneName) => HeadsetScene,
): MeasureDraw {
    const drawScene = createSceneDrawer(renderer)
    const headMatrices = new Map<string, HeadMatrix>()
    const roomMatrix = new Float32Array(16)
    /** Reused for every controller: the renderer reads it as soon as it draws. */
    const pointerMatrix = new Float32Array(16)

    return (flow, head, views, rays) => {
        renderer.clear(layer.framebuffer, layer.framebufferWidth, layer.framebufferHeight)
        const probe = flow.stage === 'asking' ? currentProbe(flow.progress) : null

        scene.showProbe(probe)
        scene.showHighlight(highlightOf(flow, rays))
        const { background } = flow
        const behind = background.choice === 'black' ? null : sceneNamed(background.choice)
        const frame = sceneFrame(background, head)
        const message = messageOf(flow)
        const messagePicture = message === null ? null : pictureOf(message)

        for (const view of views) {
            const viewport = layer.getViewport(view)

            if (viewport === null || viewport === undefined) continue
            const viewOrientation = quaternionOf(view.transform.orientation)
            const headMatrix = headMatrixOf(headMatrices, view, relativeOrientation(head.orientation, viewOrientation))

            if (behind !== null) drawScene(viewport, view, frame, behind)
            clipMatrix(view.projectionMatrix, viewOrientation, roomMatrix)

            // Both eyes share all but the line, which only the eye being measured may see.
            if (probe !== null && view.eye === probe.eye) renderer.draw(viewport, headMatrix, scene.line)

            if (!background.bare) renderer.draw(viewport, headMatrix, scene.dot)
            renderer.draw(viewport, roomMatrix, scene.room)
            renderer.draw(viewport, roomMatrix, scene.fill)

            for (const ray of rays) {
                clipMatrix(view.projectionMatrix, relativeOrientation(ray, viewOrientation), pointerMatrix)
                renderer.draw(viewport, pointerMatrix, scene.pointer)
            }

            if (messagePicture !== null) renderer.drawPicture(viewport, headMatrix, messagePicture)
        }
    }
}
