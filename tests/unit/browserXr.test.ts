import { describe, expect, it, vi } from 'vitest'
import { browserMeasureEnvironment, browserXr, type XrWindow } from '../../src/platform/browserXr'

function canvasWith(context: unknown): { canvas: HTMLCanvasElement; getContext: ReturnType<typeof vi.fn> } {
    const getContext = vi.fn(() => context)

    return { canvas: { getContext } as unknown as HTMLCanvasElement, getContext }
}

/** A window whose navigator holds `xr` and whose documents make canvases drawing through `context2d`. */
function fakeWindow(parts: { xr?: object; XRWebGLLayer?: XrWindow['XRWebGLLayer']; context2d?: unknown } = {}): XrWindow {
    return {
        navigator: parts.xr === undefined ? {} : { xr: parts.xr },
        ...(parts.XRWebGLLayer === undefined ? {} : { XRWebGLLayer: parts.XRWebGLLayer }),
        document: { createElement: () => canvasWith(parts.context2d ?? null).canvas },
    }
}

describe('browserXr', () => {
    it('finds nothing in a browser without WebXR, without making a WebGL context', () => {
        const { canvas, getContext } = canvasWith({})

        expect(browserXr(fakeWindow())).toBeUndefined()
        expect(browserMeasureEnvironment(fakeWindow({ XRWebGLLayer: vi.fn() }), canvas)).toBeNull()
        expect(getContext).not.toHaveBeenCalled()
    })

    it('joins the browser WebXR and a WebGL context made for it', () => {
        const xr = { isSessionSupported: vi.fn(), requestSession: vi.fn() }
        const FakeLayer = vi.fn()
        const currentWindow = fakeWindow({ xr, XRWebGLLayer: FakeLayer })
        const gl = {}
        const { canvas, getContext } = canvasWith(gl)
        const environment = browserMeasureEnvironment(currentWindow, canvas)

        expect(browserXr(currentWindow)).toBe(xr)
        expect(getContext).toHaveBeenCalledWith('webgl', { xrCompatible: true })
        expect(environment?.gl).toBe(gl)
        const session = {}

        expect(environment?.createLayer(session as never)).toBeInstanceOf(FakeLayer)
        expect(FakeLayer).toHaveBeenCalledWith(session, gl)
    })

    it('finds nothing without a layer to draw into or a WebGL context', () => {
        const { canvas, getContext } = canvasWith({})

        expect(browserMeasureEnvironment(fakeWindow({ xr: {} }), canvas)).toBeNull()
        expect(getContext).not.toHaveBeenCalled()
        expect(browserMeasureEnvironment(fakeWindow({ xr: {}, XRWebGLLayer: vi.fn() }), canvasWith(null).canvas)).toBeNull()
    })

    it('draws lines of text as a picture for the headset, or none without a 2D context', () => {
        const fillText = vi.fn()
        const drawing = fakeWindow({ xr: {}, XRWebGLLayer: vi.fn(), context2d: { fillRect: vi.fn(), fillText } })
        const lines = ['To start, look at the triangle below', 'and hold until its ring fills.']
        const picture = browserMeasureEnvironment(drawing, canvasWith({}).canvas)?.textPicture(lines)

        expect(fillText).toHaveBeenCalledTimes(2)
        expect(picture?.aspect).toBeGreaterThan(1)
        const blank = fakeWindow({ xr: {}, XRWebGLLayer: vi.fn() })

        expect(browserMeasureEnvironment(blank, canvasWith({}).canvas)?.textPicture(['x'])).toBeNull()
    })
})
