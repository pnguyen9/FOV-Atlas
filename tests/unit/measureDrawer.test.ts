import { describe, expect, it, vi } from 'vitest'
import type { AnswerMode } from '../../src/lib/answerTargets'
import type { HeadsetModel, HeadsetScene } from '../../src/lib/headsetScene'
import { startingBackground, type BackgroundState } from '../../src/lib/measureBackground'
import type { Quaternion, Vector3 } from '../../src/lib/headFrame'
import { createMeasureDrawer, createMessagePictures, type HeadsetText } from '../../src/lib/measureDrawer'
import { noPressSeconds, startFlow, type FlowState } from '../../src/lib/measureFlow'
import { MeasureScene, messageCorners, messageSpots, Mesh } from '../../src/lib/measureScene'
import { measureSteps, startMeasure } from '../../src/lib/measureSession'
import { readRenderedViews } from '../../src/lib/renderedViews'
import type { ColouredModel } from '../../src/lib/modelFile'
import type { SceneName } from '../../src/lib/scene'
import type { PictureSurface, SceneRenderer, Viewport } from '../../src/lib/sceneRenderer'
import type { TextPicture, XrLayerLike, XrViewLike } from '../../src/lib/xrSession'
import { frameViews, headAt, headTurned, readingsOf, straightHeadset, viewportAt, type HeadsetShape, identity } from './xrFixtures'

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
            expect(shown?.picture).toEqual({ lines })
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
    readonly kind: 'draw' | 'model' | 'picture'
    readonly viewport: Viewport | null
    readonly matrix: readonly number[]
    readonly mesh: Mesh | null
    readonly picture: TexImageSource | null
    readonly model: ColouredModel | null
    /** Whether shapes hid behind nearer ones when this was drawn. */
    readonly hiding: boolean
}

const leftViewport = viewportAt(0, 0, 1000, 1000)
const rightViewport = viewportAt(1000, 0, 1000, 1000)

const room: HeadsetScene = { sky: new Mesh(), solid: new Mesh(), panorama: () => null, model: () => null }
const photo: PictureSurface = { picture: {} as TexImageSource, corners: new Float32Array(9), spots: new Float32Array(6) }
const cockpit: HeadsetScene = { sky: new Mesh(), solid: null, panorama: () => photo, model: () => null }
const partOfModel = (): ColouredModel => ({ positions: new Float32Array(9), colours: new Float32Array(9), triangles: new Uint16Array(3) })
const carModel: HeadsetModel = {
    surroundings: partOfModel(),
    body: partOfModel(),
    details: { picture: {} as TexImageSource, corners: new Float32Array(9), spots: new Float32Array(6) },
}
const car: HeadsetScene = { sky: new Mesh(), solid: null, panorama: () => null, model: () => carModel }

const sceneByName: ReadonlyMap<SceneName, HeadsetScene> = new Map([['cockpit', cockpit], ['car', car]])

function drawing(getViewport: (view: XrViewLike) => Viewport | null | undefined = (view) => (view.eye === 'left' ? leftViewport : rightViewport)) {
    const drawn: Drawn[] = []
    const cleared: number[][] = []
    let hiding = false
    const nothing = { mesh: null, picture: null, model: null }
    const renderer: SceneRenderer = {
        clear: (_framebuffer, width, height) => cleared.push([width, height]),
        draw: (viewport, matrix, mesh) => drawn.push({ ...nothing, kind: 'draw', viewport, matrix: Array.from(matrix), mesh, hiding }),
        drawModel: (viewport, matrix, model) => drawn.push({ ...nothing, kind: 'model', viewport, matrix: Array.from(matrix), model, hiding }),
        drawPicture: (viewport, matrix, { picture }) => drawn.push({ ...nothing, kind: 'picture', viewport, matrix: Array.from(matrix), picture, hiding }),
        hideBehind: (on) => {
            hiding = on
        },
        dispose: vi.fn(),
    }
    const layer: XrLayerLike = { framebuffer: null, framebufferWidth: 2000, framebufferHeight: 1000, getViewport }
    const scene = new MeasureScene()
    const pictures = new Map<string, PictureSurface>()
    const pictureOf = (name: string): PictureSurface => {
        const made = pictures.get(name) ?? { picture: pictureOfLines([name]).image, corners: messageCorners(4), spots: messageSpots }

        pictures.set(name, made)
        return made
    }
    const draw = createMeasureDrawer(renderer, layer, scene, pictureOf, (name) => sceneByName.get(name) ?? room)

    return { draw, drawn, cleared, scene, pictureOf }
}

const viewsOf = (head: Quaternion, shape: HeadsetShape = straightHeadset): XrViewLike[] => frameViews(shape, head)

describe('createMeasureDrawer', () => {
    it('clears the whole layer, then draws the dot, the targets and their fill in both eyes before the questions', () => {
        const { draw, drawn, cleared, scene } = drawing()

        draw(flowIn('head'), headAt(identity), viewsOf(identity), [])
        expect(cleared).toEqual([[2000, 1000]])
        const meshes = drawn.filter((entry) => entry.kind === 'draw').map((entry) => [entry.viewport, entry.mesh])

        expect(meshes).toEqual([
            [leftViewport, scene.dot],
            [leftViewport, scene.room],
            [leftViewport, scene.fill],
            [rightViewport, scene.dot],
            [rightViewport, scene.room],
            [rightViewport, scene.fill],
        ])
    })

    it('shows the message of the answer mode before the questions, in the head frame', () => {
        const { draw, drawn, pictureOf } = drawing()

        draw(flowIn('controller'), headAt(identity), viewsOf(identity), [])
        const pictures = drawn.filter((entry) => entry.kind === 'picture')

        expect(pictures.map((entry) => entry.picture)).toEqual([pictureOf('controller').picture, pictureOf('controller').picture])
        const headMatrix = drawn.find((entry) => entry.mesh !== null)?.matrix

        expect(pictures[0]?.matrix).toEqual(headMatrix)
    })

    it('shows the offer of head pointing once no trigger pull has arrived', () => {
        const { draw, drawn, pictureOf } = drawing()

        draw({ ...flowIn('controller'), waitedSeconds: noPressSeconds }, headAt(identity), viewsOf(identity), [])
        expect(drawn.find((entry) => entry.kind === 'picture')?.picture).toBe(pictureOf('no-press').picture)
    })

    it('shows no message for a message the browser cannot draw', () => {
        const drawn: string[] = []
        const renderer: SceneRenderer = {
            clear: vi.fn(),
            draw: vi.fn(),
            drawModel: vi.fn(),
            drawPicture: () => drawn.push('picture'),
            hideBehind: vi.fn(),
            dispose: vi.fn(),
        }
        const layer: XrLayerLike = { framebuffer: null, framebufferWidth: 2000, framebufferHeight: 1000, getViewport: () => leftViewport }

        createMeasureDrawer(renderer, layer, new MeasureScene(), () => null, () => room)(flowIn('head'), headAt(identity), viewsOf(identity), [])
        expect(drawn).toEqual([])
    })

    it('shows the line only to the eye being measured once asking, the rest to both, with no message', () => {
        const { draw, drawn, scene } = drawing()

        draw({ ...flowIn('head'), stage: 'asking' }, headAt(identity), viewsOf(identity), [])
        const meshesIn = (viewport: Viewport) => drawn.filter((entry) => entry.viewport === viewport).map((entry) => entry.mesh)

        expect(meshesIn(leftViewport)).toEqual([scene.line, scene.dot, scene.room, scene.fill])
        expect(meshesIn(rightViewport)).toEqual([scene.dot, scene.room, scene.fill])
        expect(drawn.filter((entry) => entry.kind === 'picture')).toEqual([])
    })

    it('draws a pointer for each ray, in each eye', () => {
        const { draw, drawn, scene } = drawing()

        draw(flowIn('controller'), headAt(identity), viewsOf(identity), [identity, headTurned(20, 0)])
        const pointers = drawn.filter((entry) => entry.mesh === scene.pointer)

        expect(pointers.map((entry) => entry.viewport)).toEqual([leftViewport, leftViewport, rightViewport, rightViewport])
        expect(pointers[0]?.matrix).not.toEqual(pointers[1]?.matrix)
    })

    it.each([
        ['null', null],
        ['undefined', undefined],
    ])('skips a view whose viewport is %s', (_, missing) => {
        const { draw, drawn, cleared } = drawing((view) => (view.eye === 'left' ? missing : rightViewport))

        draw(flowIn('head'), headAt(identity), viewsOf(identity), [])
        expect(cleared).toHaveLength(1)
        expect(drawn.map((entry) => entry.viewport)).toEqual([rightViewport, rightViewport, rightViewport, rightViewport])
    })

    it('keeps what stays in front of the eyes as the head turns, and works it out anew when a view changes', () => {
        const headMatricesOf = (frames: readonly { head: Quaternion; shape: HeadsetShape }[]): (readonly number[])[] => {
            const { draw, drawn, scene } = drawing()

            for (const { head, shape } of frames) {
                drawn.length = 0
                draw(flowIn('head'), headAt(head), viewsOf(head, shape), [])
            }
            return drawn.filter((entry) => entry.mesh === scene.dot).map((entry) => entry.matrix)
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

        draw(flowIn('head'), headAt(identity), viewsOf(identity), [])
        const ahead = drawn.find((entry) => entry.mesh === scene.room)?.matrix

        drawn.length = 0
        const turned = headTurned(30, 0)

        draw(flowIn('head'), headAt(turned), viewsOf(turned), [])
        expect(drawn.find((entry) => entry.mesh === scene.room)?.matrix).not.toEqual(ahead)
    })

    describe('over a scene', () => {
        const over = (changes: Partial<BackgroundState>, mode: AnswerMode = 'head'): FlowState => ({
            ...flowIn(mode),
            background: { ...startingBackground, choice: 'room', ...changes },
        })
        const matrixOf = (flow: FlowState, head: Quaternion, mesh: Mesh | null, position = { right: 0, up: 0, back: 0 }): readonly number[] => {
            const { draw, drawn } = drawing()

            draw(flow, headAt(head, position), frameViews(straightHeadset, head, position), [])
            return (drawn.find((entry) => entry.mesh === mesh)?.matrix ?? []).map((value) => Math.round(value * 1e4) / 1e4 + 0)
        }

        it('draws the scene first, sky then solid, and no message on how to start', () => {
            const { draw, drawn, scene } = drawing()

            draw(over({}), headAt(identity), viewsOf(identity), [])
            const left = drawn.filter((entry) => entry.viewport === leftViewport)

            expect(left.map((entry) => entry.mesh)).toEqual([room.sky, room.solid, scene.dot, scene.room, scene.fill])
        })

        it('still offers head pointing when no trigger pull has arrived', () => {
            const { draw, drawn, pictureOf } = drawing()

            draw({ ...over({}, 'controller'), waitedSeconds: noPressSeconds }, headAt(identity), viewsOf(identity), [])
            expect(drawn.find((entry) => entry.kind === 'picture')?.picture).toBe(pictureOf('no-press').picture)
        })

        it('shows the scene to both eyes once asking, and the line still to one', () => {
            const { draw, drawn, scene } = drawing()
            const viewportsOf = (mesh: Mesh | null) => drawn.filter((entry) => entry.mesh === mesh).map((entry) => entry.viewport)

            draw({ ...over({}), stage: 'asking' }, headAt(identity), viewsOf(identity), [])
            expect(viewportsOf(room.solid)).toEqual([leftViewport, rightViewport])
            expect(viewportsOf(scene.line)).toEqual([leftViewport])
        })

        it('leaves out the dot while the scene is alone in view', () => {
            const { draw, drawn, scene } = drawing()

            draw(over({ bare: true }), headAt(identity), viewsOf(identity), [])
            expect(drawn.some((entry) => entry.mesh === scene.dot)).toBe(false)
            expect(drawn.some((entry) => entry.mesh === scene.room)).toBe(true)
        })

        it('lays the photo around the viewer in place of the sky once it has loaded', () => {
            const { draw, drawn } = drawing()

            draw(over({ choice: 'cockpit' }), headAt(identity), viewsOf(identity), [])
            expect(drawn.filter((entry) => entry.kind === 'picture').map((entry) => entry.picture)).toEqual([photo.picture, photo.picture])
            expect(drawn.some((entry) => entry.mesh === cockpit.sky)).toBe(false)
        })

        it('hides parts of a model behind nearer ones, over its surroundings and under the line and all else', () => {
            const { draw, drawn, scene } = drawing()

            draw({ ...over({ choice: 'car' }), stage: 'asking' }, headAt(identity), viewsOf(identity), [identity])
            const left = drawn.filter((entry) => entry.viewport === leftViewport)

            expect(left.map((entry) => entry.mesh ?? entry.model ?? entry.picture)).toEqual([
                car.sky, carModel.surroundings, carModel.body, carModel.details.picture, scene.line, scene.dot, scene.room, scene.fill, scene.pointer,
            ])
            expect(left.filter((entry) => entry.hiding).map((entry) => entry.model ?? entry.picture)).toEqual([carModel.body, carModel.details.picture])
        })

        it('moves a model against the head, as a sketch', () => {
            const bodyMatrix = (place: Vector3): readonly number[] => {
                const { draw, drawn } = drawing()

                draw(over({ choice: 'car' }), headAt(identity, place), frameViews(straightHeadset, identity, place), [])
                return drawn.find((entry) => entry.model === carModel.body)?.matrix ?? []
            }

            expect(bodyMatrix({ right: 0.2, up: 0, back: 0 })).not.toEqual(bodyMatrix({ right: 0, up: 0, back: 0 }))
        })

        it('keeps the scene in the room as the head turns and moves, and with the head when still', () => {
            const turned = headTurned(30, 10)
            const place = { right: 0.3, up: 0, back: 0.1 }

            expect(matrixOf(over({}), turned, room.sky)).not.toEqual(matrixOf(over({}), identity, room.sky))
            expect(matrixOf(over({}), identity, room.solid, place)).not.toEqual(matrixOf(over({}), identity, room.solid))
            expect(matrixOf(over({ still: true }), turned, room.sky)).toEqual(matrixOf(over({ still: true }), identity, room.sky))
            expect(matrixOf(over({ still: true }), turned, room.solid, place)).toEqual(matrixOf(over({ still: true }), identity, room.solid))
        })

        it('draws the targets in the room whether or not the scene is still, so the head can reach them', () => {
            const targetsMatrix = (still: boolean, head: Quaternion): readonly number[] => {
                const { draw, drawn, scene } = drawing()

                draw(over({ still }), headAt(head), viewsOf(head), [])
                return drawn.find((entry) => entry.mesh === scene.room)?.matrix ?? []
            }
            const turned = headTurned(14, -33)

            expect(targetsMatrix(true, turned)).toEqual(targetsMatrix(false, turned))
            expect(targetsMatrix(true, turned)).not.toEqual(targetsMatrix(true, identity))
        })

        it('looks the same from the anchor as a still scene does', () => {
            const place = { right: 0.3, up: 0.1, back: -0.2 }
            const anchor = { facing: 40, position: place }

            expect(matrixOf(over({ anchor }), headTurned(40, 0), room.solid, place)).toEqual(matrixOf(over({ still: true }), identity, room.solid))
        })

        it('gives each eye its own view of a sketch, and one view of the sky', () => {
            const { draw, drawn } = drawing()
            const alike = { ...straightHeadset, inner: straightHeadset.outer }

            draw(over({}), headAt(identity), viewsOf(identity, alike), [])
            const matricesOf = (mesh: Mesh | null) => drawn.filter((entry) => entry.mesh === mesh).map((entry) => entry.matrix)
            const [leftSky, rightSky] = matricesOf(room.sky)
            const [leftSolid, rightSolid] = matricesOf(room.solid)

            expect(leftSky).toEqual(rightSky)
            expect(leftSolid).not.toEqual(rightSolid)
        })
    })
})
