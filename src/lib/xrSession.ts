/**
 * The members of WebXR the measure uses, and opening a headset session with them.
 *
 * Only the few members used are described here, so tests can stand in for the browser and the
 * page needs no WebXR type package. The session asks for nothing beyond what an immersive session
 * always has: no camera, no room layout, no hand data.
 */

import type { DomPosition, DomQuaternion } from './headFrame.ts'
import type { Viewport } from './sceneRenderer.ts'

/**
 * The distances between which the headset draws, in metres. The nearer one lets a wearer lean
 * close to a steering wheel or a pillar; far enough from zero to still tell apart surfaces a
 * fraction of a millimetre away from each other at arm's length.
 */
const drawnDepths = { depthNear: 0.05, depthFar: 1000 } as const

export interface XrTransformLike {
    readonly position: DomPosition
    readonly orientation: DomQuaternion
}
export interface XrViewLike {
    readonly eye: string
    readonly projectionMatrix: ArrayLike<number>
    readonly transform: XrTransformLike
}
export interface XrViewerPoseLike {
    readonly transform: XrTransformLike
    readonly views: readonly XrViewLike[]
}
export type XrSpaceLike = object
export type XrReferenceSpaceLike = XrSpaceLike
export interface XrPoseLike {
    readonly transform: XrTransformLike
}
export interface XrFrameLike {
    getViewerPose(space: XrReferenceSpaceLike): XrViewerPoseLike | null | undefined
    getPose(space: XrSpaceLike, baseSpace: XrReferenceSpaceLike): XrPoseLike | null | undefined
}
export interface XrInputSourceLike {
    /** 'tracked-pointer' for a hand-held controller; 'gaze' and 'screen' rays don't come from a hand. */
    readonly targetRayMode: string
    readonly targetRaySpace: XrSpaceLike
}
export interface XrLayerLike {
    readonly framebuffer: WebGLFramebuffer | null
    readonly framebufferWidth: number
    readonly framebufferHeight: number
    getViewport(view: XrViewLike): Viewport | null | undefined
}
export interface XrSessionLike {
    readonly visibilityState: string
    readonly inputSources: Iterable<XrInputSourceLike>
    requestReferenceSpace(type: 'local'): Promise<XrReferenceSpaceLike>
    updateRenderState(state: { readonly baseLayer: XrLayerLike; readonly depthNear: number; readonly depthFar: number }): void
    requestAnimationFrame(callback: (time: number, frame: XrFrameLike) => void): number
    end(): Promise<void>
    addEventListener(type: 'end' | 'visibilitymaskchange' | 'select', listener: (event: unknown) => void): void
}
export interface XrSystemLike {
    isSessionSupported(mode: 'immersive-vr'): Promise<boolean>
    requestSession(mode: 'immersive-vr', init: { readonly requiredFeatures: readonly string[] }): Promise<XrSessionLike>
}

/** A picture of some text, and how many times wider than high it is. */
export interface TextPicture {
    readonly image: TexImageSource
    readonly aspect: number
}

/** What the page hands over: the browser's WebXR, a WebGL context made for it, and text drawing. */
export interface MeasureEnvironment {
    readonly xr: XrSystemLike
    readonly gl: WebGLRenderingContext
    /** A layer drawing on `gl` for `session`, able to hide what lies behind something nearer. */
    createLayer(session: XrSessionLike): XrLayerLike
    /** A picture of these lines of text, to show in the headset, or null when the browser can't make one. */
    textPicture(lines: readonly string[]): TextPicture | null
    /** A picture of the site by its path under `public/`, ready to draw, or null when it can't be had. */
    picture(path: string): Promise<TexImageSource | null>
    /** A file of the site by its path under `public/`, or null when it can't be had. */
    file(path: string): Promise<ArrayBuffer | null>
}

export type SessionOpening =
    | { readonly ok: true; readonly session: XrSessionLike; readonly layer: XrLayerLike; readonly space: XrReferenceSpaceLike }
    | { readonly ok: false }

/**
 * Asks the browser for a headset session and sets it up to draw on a layer of `environment.gl`,
 * facing the room as the session starts.
 *
 * `granted` hears the session as soon as the browser grants it, before the setup awaits anything:
 * the session can end, or report its mask, while it is still being set up. A session whose setup
 * fails stays open; ending it is left to whoever heard it granted.
 */
export async function openSession(environment: MeasureEnvironment, granted: (session: XrSessionLike) => void): Promise<SessionOpening> {
    let session: XrSessionLike

    try {
        session = await environment.xr.requestSession('immersive-vr', { requiredFeatures: ['local'] })
    } catch {
        return { ok: false }
    }
    granted(session)

    try {
        const layer = environment.createLayer(session)

        session.updateRenderState({ baseLayer: layer, ...drawnDepths })
        const space = await session.requestReferenceSpace('local')

        return { ok: true, session, layer, space }
    } catch {
        return { ok: false }
    }
}
