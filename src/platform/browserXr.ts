/**
 * The browser's own WebXR objects, described by the few members `xrSession.ts` lists, and the
 * text drawing it needs. The TypeScript DOM library doesn't describe WebXR, so they are looked up
 * here, once.
 */

import type { MeasureEnvironment, TextPicture, XrLayerLike, XrSessionLike, XrSystemLike } from '../lib/xrSession.ts'

type LayerConstructor = new (session: XrSessionLike, gl: WebGLRenderingContext) => XrLayerLike

/** The parts of the browser's window this module uses. */
export interface XrWindow {
    /** Holds `xr` in a browser with WebXR; the DOM library describes it without. */
    readonly navigator: object
    readonly XRWebGLLayer?: LayerConstructor
    readonly document: { createElement(tagName: 'canvas'): HTMLCanvasElement }
}

export function browserXr(currentWindow: XrWindow): XrSystemLike | undefined {
    return (currentWindow.navigator as { readonly xr?: XrSystemLike }).xr
}

const textLook = { lineHeight: 64, font: '44px system-ui, sans-serif', width: 1024 } as const

/** White text on black, centred line by line, drawn on a canvas the headset shows as a picture. */
function textPicture(currentWindow: XrWindow, lines: readonly string[]): TextPicture | null {
    const canvas = currentWindow.document.createElement('canvas')

    canvas.width = textLook.width
    canvas.height = textLook.lineHeight * (lines.length + 1)
    const context = canvas.getContext('2d')

    if (context === null) return null
    context.fillStyle = '#000'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = '#fff'
    context.font = textLook.font
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    lines.forEach((text, lineIndex) => {
        context.fillText(text, canvas.width / 2, textLook.lineHeight * (lineIndex + 1))
    })
    return { image: canvas, aspect: canvas.width / canvas.height }
}

/** WebXR and a WebGL context on `canvas` made for it, or null when the browser offers either not. */
export function browserMeasureEnvironment(currentWindow: XrWindow, canvas: HTMLCanvasElement): MeasureEnvironment | null {
    const xr = browserXr(currentWindow)
    const Layer = currentWindow.XRWebGLLayer

    if (xr === undefined || Layer === undefined) return null
    const gl = canvas.getContext('webgl', { xrCompatible: true })

    if (gl === null) return null
    return { xr, gl, createLayer: (session) => new Layer(session, gl), textPicture: (lines) => textPicture(currentWindow, lines) }
}
