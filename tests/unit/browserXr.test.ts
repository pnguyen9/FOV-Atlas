import { describe, expect, it, vi } from 'vitest'
import { browserMeasureEnvironment, browserXr, type XrWindow } from '../../src/platform/browserXr'

function canvasWith(context: unknown): { canvas: HTMLCanvasElement; getContext: ReturnType<typeof vi.fn> } {
    const getContext = vi.fn(() => context)

    return { canvas: { getContext } as unknown as HTMLCanvasElement, getContext }
}

interface WindowParts {
    readonly xr?: object
    readonly XRWebGLLayer?: XrWindow['XRWebGLLayer']
    readonly context2d?: unknown
    /** The image element its document makes, in place of a canvas. */
    readonly image?: object
    readonly createImageBitmap?: XrWindow['createImageBitmap']
    readonly fetch?: XrWindow['fetch']
}

/** A window whose navigator holds `xr` and whose documents make canvases drawing through `context2d`. */
function fakeWindow(parts: WindowParts = {}): XrWindow {
    return {
        navigator: parts.xr === undefined ? {} : { xr: parts.xr },
        ...(parts.XRWebGLLayer === undefined ? {} : { XRWebGLLayer: parts.XRWebGLLayer }),
        document: { createElement: (() => parts.image ?? canvasWith(parts.context2d ?? null).canvas) as unknown as XrWindow['document']['createElement'] },
        createImageBitmap: parts.createImageBitmap ?? vi.fn(),
        fetch: parts.fetch ?? vi.fn(),
    }
}

describe('browserXr', () => {
    it('finds nothing in a browser without WebXR, without making a WebGL context', () => {
        const { canvas, getContext } = canvasWith({})

        expect(browserXr(fakeWindow())).toBeUndefined()
        expect(browserMeasureEnvironment(fakeWindow({ XRWebGLLayer: vi.fn() }), canvas, '/base/')).toBeNull()
        expect(getContext).not.toHaveBeenCalled()
    })

    it('joins the browser WebXR and a WebGL context made for it', () => {
        const xr = { isSessionSupported: vi.fn(), requestSession: vi.fn() }
        const FakeLayer = vi.fn()
        const currentWindow = fakeWindow({ xr, XRWebGLLayer: FakeLayer })
        const gl = {}
        const { canvas, getContext } = canvasWith(gl)
        const environment = browserMeasureEnvironment(currentWindow, canvas, '/base/')

        expect(browserXr(currentWindow)).toBe(xr)
        expect(getContext).toHaveBeenCalledWith('webgl', { xrCompatible: true })
        expect(environment?.gl).toBe(gl)
        const session = {}

        expect(environment?.createLayer(session as never)).toBeInstanceOf(FakeLayer)
        expect(FakeLayer).toHaveBeenCalledWith(session, gl, { depth: true })
    })

    it('finds nothing without a layer to draw into or a WebGL context', () => {
        const { canvas, getContext } = canvasWith({})

        expect(browserMeasureEnvironment(fakeWindow({ xr: {} }), canvas, '/base/')).toBeNull()
        expect(getContext).not.toHaveBeenCalled()
        expect(browserMeasureEnvironment(fakeWindow({ xr: {}, XRWebGLLayer: vi.fn() }), canvasWith(null).canvas, '/base/')).toBeNull()
    })

    it('draws lines of text as a picture for the headset, or none without a 2D context', () => {
        const fillText = vi.fn()
        const drawing = fakeWindow({ xr: {}, XRWebGLLayer: vi.fn(), context2d: { fillRect: vi.fn(), fillText } })
        const lines = ['To start, look at the triangle below', 'and hold until its ring fills.']
        const picture = browserMeasureEnvironment(drawing, canvasWith({}).canvas, '/base/')?.textPicture(lines)

        expect(fillText).toHaveBeenCalledTimes(2)
        expect(picture?.aspect).toBeGreaterThan(1)
        const blank = fakeWindow({ xr: {}, XRWebGLLayer: vi.fn() })

        expect(browserMeasureEnvironment(blank, canvasWith({}).canvas, '/base/')?.textPicture(['x'])).toBeNull()
    })

    describe('a picture of the site', () => {
        const gl = { MAX_TEXTURE_SIZE: 1, getParameter: () => 4096 }
        const environmentLoading = (decode: () => Promise<void>, createImageBitmap: XrWindow['createImageBitmap']) => {
            const image = { src: '', naturalWidth: 8192, naturalHeight: 4096, decode }
            const currentWindow = fakeWindow({ xr: {}, XRWebGLLayer: vi.fn(), image, createImageBitmap })

            return { image, environment: browserMeasureEnvironment(currentWindow, canvasWith(gl).canvas, '/base/') }
        }

        it('is loaded from where the site is served, no larger than the graphics card takes', async () => {
            const bitmap = {} as ImageBitmap
            const createImageBitmap = vi.fn(() => Promise.resolve(bitmap))
            const { image, environment } = environmentLoading(() => Promise.resolve(), createImageBitmap)

            expect(await environment?.picture('scenes/one.webp')).toBe(bitmap)
            expect(image.src).toBe('/base/scenes/one.webp')
            expect(createImageBitmap).toHaveBeenCalledWith(image, { resizeWidth: 4096, resizeHeight: 2048 })
        })

        it('is null when it cannot be loaded', async () => {
            const { environment } = environmentLoading(() => Promise.reject(new Error('missing')), vi.fn())

            expect(await environment?.picture('scenes/one.webp')).toBeNull()
        })
    })

    describe('a file of the site', () => {
        const environmentFetching = (fetch: XrWindow['fetch']) =>
            browserMeasureEnvironment(fakeWindow({ xr: {}, XRWebGLLayer: vi.fn(), fetch }), canvasWith({}).canvas, '/base/')

        it('is loaded from where the site is served', async () => {
            const fetch = vi.fn(() => Promise.resolve(new Response(new Uint8Array([1, 2, 3]))))
            const file = await environmentFetching(fetch)?.file('scenes/one.bin')

            expect(fetch).toHaveBeenCalledWith('/base/scenes/one.bin')
            expect(new Uint8Array(file ?? new ArrayBuffer(0))).toEqual(new Uint8Array([1, 2, 3]))
        })

        it.each<[string, XrWindow['fetch']]>([
            ['is missing', () => Promise.resolve(new Response('Not found', { status: 404 }))],
            ['cannot be loaded', () => Promise.reject(new Error('offline'))],
        ])('is null when it %s', async (_, fetch) => {
            expect(await environmentFetching(fetch)?.file('scenes/one.bin')).toBeNull()
        })
    })
})
