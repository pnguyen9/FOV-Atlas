import { describe, expect, it } from 'vitest'
import { messages } from './allMessages'
import type { ChartCurve, ChartOutline } from '../../src/components/radar/radarDrawing'
import {
    chartReachOf,
    drawnCurvesOf,
    drawnOutlinesOf,
    litClassOf,
    litKeyOf,
    oneEyeLabelGap,
    sceneLayerOf,
    sketchShapesOf,
} from '../../src/components/radar/radarPlot'
import { directionPoint, outlinePath, plotRadius, radialScale, shapeCurve, shapePath, tooltipBox } from '../../src/lib/radarGeometry'
import { photoLimitDegrees, sceneOf, sceneShapes, type SketchScene } from '../../src/lib/scene'

const words = messages.radar
const scale = radialScale(70)

const curve: ChartCurve = {
    key: '7',
    colourClass: 'series-1',
    label: 'someone',
    drawn: null,
    shape: { up: 35, left: 52, down: 40 },
    oneEye: [],
    filled: true,
    dashed: false,
    emphasised: false,
    mean: false,
}
const outline: ChartOutline = {
    key: '-1',
    colourClass: 'series-2',
    kind: 'own',
    outlines: [
        [
            { turn: 0, degrees: 30 },
            { turn: Math.PI, degrees: 30 },
        ],
    ],
}

describe('chartReachOf', () => {
    it('reaches past the widest shape, one-eye angle and outline', () => {
        expect(chartReachOf([curve], [])).toBe(70)
        expect(chartReachOf([{ ...curve, oneEye: [{ eye: 'left', direction: 'right', degrees: 75 }] }], [])).toBe(80)
        expect(chartReachOf([curve], [{ ...outline, outlines: [[{ turn: 0, degrees: 95 }]] }])).toBe(100)
    })

    it('keeps its smallest reach with nothing drawn', () => {
        expect(chartReachOf([], [])).toBe(70)
    })
})

describe('drawnCurvesOf', () => {
    it('draws the curve and a dot per direction, each with its label and a title naming the series', () => {
        const [drawn] = drawnCurvesOf([curve], scale, words)

        expect(drawn).toMatchObject({ ...curve, ...shapeCurve(curve.shape, scale), oneEyeDots: [] })
        const up = drawn?.points.find((point) => point.direction === 'up')

        expect(up?.screenY).toBeCloseTo(-plotRadius / 2)
        expect(up?.tip).toEqual({ colourClass: 'series-1', text: 'Up: 35.0°', box: tooltipBox(directionPoint('up', scale(35)), 'Up: 35.0°') })
        expect(up?.title).toBe('someone, Up: 35.0°')
        expect(drawn?.points.map((point) => point.direction)).toEqual(['up', 'left', 'down'])
    })

    it('marks a one-eye angle with a dot and the eye’s letter just outside it', () => {
        const oneEye = { ...curve, oneEye: [{ eye: 'right', direction: 'down-left', degrees: 47.25 }] } as const
        const [dot] = drawnCurvesOf([oneEye], scale, words)[0]?.oneEyeDots ?? []
        const text = 'Down-left: 47.3°, right eye only'

        expect(dot).toEqual({
            key: 'right-down-left',
            dot: directionPoint('down-left', scale(47.25)),
            label: directionPoint('down-left', scale(47.25) + oneEyeLabelGap),
            letter: 'R',
            title: `someone, ${text}`,
            tip: { colourClass: 'series-1', text, box: tooltipBox(directionPoint('down-left', scale(47.25)), text) },
        })
    })
})

describe('drawnOutlinesOf', () => {
    it('draws a path per outline of a series', () => {
        const points = outline.outlines[0] ?? []

        expect(drawnOutlinesOf([outline], scale)).toEqual([{ ...outline, paths: [outlinePath(points, scale)] }])
    })
})

describe('litKeyOf and litClassOf', () => {
    it('lights the highlighted curve or outline while it is drawn', () => {
        expect(litKeyOf('7', [curve], [outline])).toBe('7')
        expect(litKeyOf('-1', [curve], [outline])).toBe('-1')
    })

    it('lights nothing for a key not drawn, or none', () => {
        expect(litKeyOf('gone', [curve], [outline])).toBeNull()
        expect(litKeyOf(null, [curve], [outline])).toBeNull()
    })

    it('fades every entry but the lit one, and none while nothing is lit', () => {
        expect(litClassOf('7', '7')).toEqual({ lit: true, faded: false })
        expect(litClassOf('7', '-1')).toEqual({ lit: false, faded: true })
        expect(litClassOf(null, '7')).toEqual({ lit: false, faded: false })
    })
})

describe('sketchShapesOf', () => {
    it('projects a sketch scene’s shapes on the scale', () => {
        expect(sketchShapesOf('room', scale)).toEqual(sceneShapes(sceneOf('room') as SketchScene, scale))
    })

    it('has no shapes for a scene shown as a picture, or without a scene', () => {
        expect(sketchShapesOf('cockpit', scale)).toEqual([])
        expect(sketchShapesOf('car', scale)).toEqual([])
        expect(sketchShapesOf(null, scale)).toEqual([])
    })
})

describe('sceneLayerOf', () => {
    const window = curve.shape
    const bothEyes = { up: 30, left: 40, down: 35 }
    const settings = { scale, sketchShapes: [{ path: 'M0,0', fill: '#fff' }], baseUrl: '/fov/' }

    it('paints the sketch behind a dimmer with the window cut out, and marks what both eyes see', () => {
        const layer = sceneLayerOf({ ...settings, view: { scene: 'room', window, bothEyes } })
        const room = sceneOf('room')

        expect(layer).toEqual({
            photo: null,
            shapes: settings.sketchShapes,
            sky: room.sky,
            ground: room.ground,
            dimmer: `M-${String(plotRadius)},-${String(plotRadius)}h${String(2 * plotRadius)}` +
                `v${String(2 * plotRadius)}h-${String(2 * plotRadius)}Z ${shapePath(window, scale)}`,
            bothEyes: shapeCurve(bothEyes, scale).spans,
        })
    })

    it.each(['cockpit', 'car'] as const)('serves the picture of the %s from the site’s base, its disc reaching straight behind', (name) => {
        const layer = sceneLayerOf({ ...settings, view: { scene: name, window, bothEyes: null } })

        expect(layer?.photo).toEqual({ href: `/fov/scenes/${name}.webp`, radius: scale(photoLimitDegrees) })
        expect(layer?.bothEyes).toEqual([])
    })

    it('paints nothing without a scene or a window', () => {
        expect(sceneLayerOf({ ...settings, view: { scene: null, window, bothEyes } })).toBeNull()
        expect(sceneLayerOf({ ...settings, view: { scene: 'room', window: null, bothEyes } })).toBeNull()
    })
})
