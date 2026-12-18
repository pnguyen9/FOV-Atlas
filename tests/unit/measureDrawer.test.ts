import { describe, expect, it, vi } from 'vitest'
import type { AnswerMode } from '../../src/lib/answerTargets'
import type { Quaternion } from '../../src/lib/headFrame'
import { createMeasureDrawer, createMessagePictures, type HeadsetText, type MessagePicture } from '../../src/lib/measureDrawer'
import { noPressSeconds, startFlow, type FlowState } from '../../src/lib/measureFlow'
import { MeasureScene, messageCorners, type Mesh } from '../../src/lib/measureScene'
import { measureSteps, startMeasure } from '../../src/lib/measureSession'
import { readRenderedViews } from '../../src/lib/renderedViews'
import type { SceneRenderer, Viewport } from '../../src/lib/sceneRenderer'
import type { TextPicture, XrLayerLike, XrViewLike } from '../../src/lib/xrSession'
import { frameViews, headTurned, readingsOf, straightHeadset, viewportAt, type HeadsetShape, identity } from './xrFixtures'

const headsetText: HeadsetText = { head: ['Look at Start'], controller: ['Point at Start'], 'no-press': ['No trigger pull'] }

const pictureOfLines = (lines: readonly string[]): TextPicture => ({ image: { lines } as unknown as TexImageSource, aspect: 4 })

describe('createMessagePictures', () => {
    it("makes each message's picture from its own lines, laid on a rectangle as wide as the picture", () => {
        const textPicture = vi.fn(pictureOfLines)
        const pictureOf = createMessagePictures(textPicture, headsetText)

        for (const [name, lines] of [
            ['head', headsetText.head],
            ['controller', headsetText.controller],
            ['no-press', headsetText['no-press']],
        ] as const) {
            const shown = pictureOf(name)

            expect(textPicture).toHaveBeenLastCalledWith(lines)
            expect(shown?.picture.image).toEqual({ lines })
            expect(shown?.corners).toEqual(messageCorners(4))
        }
    })

    it('makes each picture once', () => {
        const textPicture = vi.fn(pictureOfLines)
        const pictureOf = createMessagePictures(textPicture, headsetText)

        expect(pictureOf('head')).toBe(pictureOf('head'))
        expect(textPicture).toHaveBeenCalledTimes(1)
    })

    it('asks once for a picture the browser cannot make, and shows none', () => {
        const textPicture = vi.fn((): TextPicture | null => null)
        const pictureOf = createMessagePictures(textPicture, headsetText)

        expect(pictureOf('controller')).toBeNull()
        expect(pictureOf('controller')).toBeNull()
        expect(textPicture).toHaveBeenCalledTimes(1)
    })
})

function flowIn(mode: AnswerMode): FlowState {
    const read = readRenderedViews(readingsOf(straightHeadset))

    if (!read.ok) throw new Error(read.error)
    return startFlow(startMeasure(measureSteps('principal', read)), mode)
}

interface Drawn {
    readonly kind: 'clear' | 'draw' | 'picture'
    readonly viewport: Viewport | null
    readonly matrix: readonly number[]
    readonly mesh: Mesh | null
    readonly picture: TexImageSource | null
}

const leftViewport = viewportAt(0, 0, 1000, 1000)
const rightViewport = viewportAt(1000, 0, 1000, 1000)

function drawing(getViewport: (view: XrViewLike) => Viewport | null | undefined = (view) => (view.eye === 'left' ? leftViewport : rightViewport)) {
    const drawn: Drawn[] = []
    const cleared: number[][] = []
    const renderer: SceneRenderer = {
        clear: (_framebuffer, width, height) => cleared.push([width, height]),
        draw: (viewport, matrix, mesh) => drawn.push({ kind: 'draw', viewport, matrix: Array.from(matrix), mesh, picture: null }),
        drawPicture: (viewport, matrix, picture) => drawn.push({ kind: 'picture', viewport, matrix: Array.from(matrix), mesh: null, picture }),
        dispose: vi.fn(),
    }
    const layer: XrLayerLike = { framebuffer: null, framebufferWidth: 2000, framebufferHeight: 1000, getViewport }
    const scene = new MeasureScene()
    const pictures = new Map<string, MessagePicture>()
    const pictureOf = (name: string): MessagePicture => {
        const made = pictures.get(name) ?? { picture: pictureOfLines([name]), corners: messageCorners(4) }

        pictures.set(name, made)
        return made
    }
    const draw = createMeasureDrawer(renderer, layer, scene, pictureOf)

    return { draw, drawn, cleared, scene, pictureOf }
}

const viewsOf = (head: Quaternion, shape: HeadsetShape = straightHeadset): XrViewLike[] => frameViews(shape, head)

describe('createMeasureDrawer', () => {
    it('clears the whole layer, then draws the dot, the targets and their fill in both eyes before the questions', () => {
        const { draw, drawn, cleared, scene } = drawing()

        draw(flowIn('head'), identity, viewsOf(identity), [])
        expect(cleared).toEqual([[2000, 1000]])
        const meshes = drawn.filter((entry) => entry.kind === 'draw').map((entry) => [entry.viewport, entry.mesh])

        expect(meshes).toEqual([
            [leftViewport, scene.head],
            [leftViewport, scene.room],
            [leftViewport, scene.fill],
            [rightViewport, scene.head],
            [rightViewport, scene.room],
            [rightViewport, scene.fill],
        ])
    })

    it('shows the message of the answer mode before the questions, in the head frame', () => {
        const { draw, drawn, pictureOf } = drawing()

        draw(flowIn('controller'), identity, viewsOf(identity), [])
        const pictures = drawn.filter((entry) => entry.kind === 'picture')

        expect(pictures.map((entry) => entry.picture)).toEqual([pictureOf('controller').picture.image, pictureOf('controller').picture.image])
        const headMatrix = drawn.find((entry) => entry.mesh !== null)?.matrix

        expect(pictures[0]?.matrix).toEqual(headMatrix)
    })

    it('shows the offer of head pointing once no trigger pull has arrived', () => {
        const { draw, drawn, pictureOf } = drawing()

        draw({ ...flowIn('controller'), waitedSeconds: noPressSeconds }, identity, viewsOf(identity), [])
        expect(drawn.find((entry) => entry.kind === 'picture')?.picture).toBe(pictureOf('no-press').picture.image)
    })

    it('shows no message for a message the browser cannot draw', () => {
        const drawn: string[] = []
        const renderer: SceneRenderer = { clear: vi.fn(), draw: vi.fn(), drawPicture: () => drawn.push('picture'), dispose: vi.fn() }
        const layer: XrLayerLike = { framebuffer: null, framebufferWidth: 2000, framebufferHeight: 1000, getViewport: () => leftViewport }

        createMeasureDrawer(renderer, layer, new MeasureScene(), () => null)(flowIn('head'), identity, viewsOf(identity), [])
        expect(drawn).toEqual([])
    })

    it('draws only in the eye being measured once asking, with no message', () => {
        const { draw, drawn } = drawing()

        draw({ ...flowIn('head'), stage: 'asking' }, identity, viewsOf(identity), [])
        expect(drawn.every((entry) => entry.viewport === leftViewport)).toBe(true)
        expect(drawn.filter((entry) => entry.kind === 'picture')).toEqual([])
        expect(drawn).toHaveLength(3)
    })

    it('draws a pointer for each ray, in each eye', () => {
        const { draw, drawn, scene } = drawing()

        draw(flowIn('controller'), identity, viewsOf(identity), [identity, headTurned(20, 0)])
        const pointers = drawn.filter((entry) => entry.mesh === scene.pointer)

        expect(pointers.map((entry) => entry.viewport)).toEqual([leftViewport, leftViewport, rightViewport, rightViewport])
        expect(pointers[0]?.matrix).not.toEqual(pointers[1]?.matrix)
    })

    it.each([
        ['null', null],
        ['undefined', undefined],
    ])('skips a view whose viewport is %s', (_, missing) => {
        const { draw, drawn, cleared } = drawing((view) => (view.eye === 'left' ? missing : rightViewport))

        draw(flowIn('head'), identity, viewsOf(identity), [])
        expect(cleared).toHaveLength(1)
        expect(drawn.map((entry) => entry.viewport)).toEqual([rightViewport, rightViewport, rightViewport, rightViewport])
    })

    it('keeps what stays in front of the eyes as the head turns, and works it out anew when a view changes', () => {
        const headMatricesOf = (frames: readonly { head: Quaternion; shape: HeadsetShape }[]): (readonly number[])[] => {
            const { draw, drawn, scene } = drawing()

            for (const { head, shape } of frames) {
                drawn.length = 0
                draw(flowIn('head'), head, viewsOf(head, shape), [])
            }
            return drawn.filter((entry) => entry.mesh === scene.head).map((entry) => entry.matrix)
        }
        const turned = headTurned(30, 10)
        const narrower = { ...straightHeadset, outer: 50 }
        const turnedOutward = { ...straightHeadset, turn: 10 }
        const straight = headMatricesOf([{ head: identity, shape: straightHeadset }])

        expect(headMatricesOf([{ head: identity, shape: straightHeadset }, { head: turned, shape: straightHeadset }])).toEqual(straight)
        expect(headMatricesOf([{ head: identity, shape: straightHeadset }, { head: identity, shape: narrower }])).toEqual(
            headMatricesOf([{ head: identity, shape: narrower }]),
        )
        expect(headMatricesOf([{ head: identity, shape: straightHeadset }, { head: identity, shape: turnedOutward }])).toEqual(
            headMatricesOf([{ head: identity, shape: turnedOutward }]),
        )
        expect(headMatricesOf([{ head: identity, shape: narrower }])).not.toEqual(straight)
    })

    it('draws the targets in the room, following the head', () => {
        const { draw, drawn, scene } = drawing()

        draw(flowIn('head'), identity, viewsOf(identity), [])
        const ahead = drawn.find((entry) => entry.mesh === scene.room)?.matrix

        drawn.length = 0
        const turned = headTurned(30, 0)

        draw(flowIn('head'), turned, viewsOf(turned), [])
        expect(drawn.find((entry) => entry.mesh === scene.room)?.matrix).not.toEqual(ahead)
    })
})
