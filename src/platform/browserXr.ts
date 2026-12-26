/**
 * The browser's own WebXR objects, described by the few members `xrSession.ts` lists, and the
 * text drawing it needs. The TypeScript DOM library doesn't describe WebXR, so they are looked up
 * here, once.
 */

import type { MeasureEnvironment, TextPicture, XrLayerLike, XrSessionLike, XrSystemLike } from '../lib/xrSession.ts'

type LayerConstructor = new (session: XrSessionLike, gl: WebGLRenderingContext, options: { readonly depth: boolean }) => XrLayerLike

/** The parts of the browser's window this module uses. */
export interface XrWindow {
    /** Holds `xr` in a browser with WebXR; the DOM library describes it without. */
    readonly navigator: object
    readonly XRWebGLLayer?: LayerConstructor
    readonly document: {
        createElement(tagName: 'canvas'): HTMLCanvasElement
        createElement(tagName: 'img'): HTMLImageElement
    }
    createImageBitmap(image: ImageBitmapSource, options?: ImageBitmapOptions): Promise<ImageBitmap>
    fetch(address: string): Promise<Response>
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

/** The picture at `address`, decoded ahead of drawing and no larger than the graphics card takes, or null when it can't be had. */
async function loadedPicture(currentWindow: XrWindow, address: string, largestSide: number): Promise<TexImageSource | null> {
    const image = currentWindow.document.createElement('img')

    image.src = address

    try {
        await image.decode()
        const share = Math.min(1, largestSide / Math.max(image.naturalWidth, image.naturalHeight))

        return await currentWindow.createImageBitmap(image, {
            resizeWidth: Math.floor(image.naturalWidth * share),
            resizeHeight: Math.floor(image.naturalHeight * share),
        })
    } catch {
        return null
    }
}

/** The file at `address`, or null when it can't be had. */
async function loadedFile(currentWindow: XrWindow, address: string): Promise<ArrayBuffer | null> {
    try {
        const response = await currentWindow.fetch(address)

        return response.ok ? await response.arrayBuffer() : null
    } catch {
        return null
    }
}

/**
 * WebXR and a WebGL context on `canvas` made for it, or null when the browser offers either not.
 * `baseUrl` is where the site is served from, which its pictures' addresses start with.
 */
export function browserMeasureEnvironment(currentWindow: XrWindow, canvas: HTMLCanvasElement, baseUrl: string): MeasureEnvironment | null {
    const xr = browserXr(currentWindow)
    const Layer = currentWindow.XRWebGLLayer

    if (xr === undefined || Layer === undefined) return null
    const gl = canvas.getContext('webgl', { xrCompatible: true })

    if (gl === null) return null
    return {
        xr,
        gl,
        createLayer: (session) => new Layer(session, gl, { depth: true }),
        textPicture: (lines) => textPicture(currentWindow, lines),
        picture: (path) => loadedPicture(currentWindow, `${baseUrl}${path}`, Number(gl.getParameter(gl.MAX_TEXTURE_SIZE))),
        file: (path) => loadedFile(currentWindow, `${baseUrl}${path}`),
    }
}
