import { describe, expect, it } from 'vitest'
import { messages } from '../../src/i18n/generated/en'
import {
    chartCurvesOf,
    chartOutlinesOf,
    drawnSeriesOf,
    drawnShapesOf,
    outlinedSeriesOf,
    renderedNotesOf,
    sceneViewOf,
    seeingIn,
    shapedSeriesOf,
    showsOneEyeIn,
    showsUnmeasuredIn,
    throughGazeOf,
    throughSeriesOf,
    type ChartCurve,
} from '../../src/components/radar/radarDrawing'
import { colourClass } from '../../src/components/seriesColour'
import { measureSeries, type RadarSeries } from '../../src/components/radar/radarSeries'
import { pictureOutline } from '../../src/lib/flatPicture'
import { eyeView } from '../../src/lib/fovStats'
import { atlasBeyond, atlasIndex, testHmdQuest, vrhpBeyond } from './siteFixtures'

const words = messages.radar.series
const single = measureSeries({
    words,
    key: '7',
    label: 'someone · issue #7',
    name: 'someone #7',
    colour: 1,
    seeText: 'it',
    submission: atlasBeyond,
})
const own = measureSeries({
    words,
    key: '-1',
    label: 'you',
    name: 'you',
    colour: 2,
    dashed: true,
    seeText: 'your measure',
    submission: atlasIndex,
})
/** A group drawn through its mean only, with no outline of its own. */
const group: RadarSeries = {
    ...single,
    key: 'beyond',
    label: 'Beyond · mean (n=2)',
    measures: null,
    meanMeasures: vrhpBeyond.measures,
    meanLabel: 'Beyond · mean (n=2)',
    drawn: null,
    rendered: undefined,
    renderedNote: '',
    colour: 3,
    gaze: null,
}
/** A group no measure matches, drawn by neither shape nor mean. */
const empty: RadarSeries = { ...group, key: 'index', meanMeasures: null, meanLabel: '' }

describe('shapedSeriesOf and throughSeriesOf', () => {
    const shaped = shapedSeriesOf([group, single, own], false)

    it('keeps only the series with a shape of their own while the means are hidden', () => {
        expect(shaped.map((item) => item.key)).toEqual(['7', '-1'])
    })

    it('adds each mean drawn, keyed and named as its curve', () => {
        const withMeans = shapedSeriesOf([group, single, empty], true)

        expect(withMeans.map((item) => [item.key, item.name])).toEqual([['beyond:mean', 'Beyond · mean (n=2)'], ['7', 'someone #7']])
        expect(withMeans[0]?.measures).toBe(vrhpBeyond.measures)
    })

    it('looks through the chosen series, or the first with a shape', () => {
        expect(throughSeriesOf(shaped, '-1')?.key).toBe('-1')
        expect(throughSeriesOf(shaped, null)?.key).toBe('7')
        expect(throughSeriesOf(shaped, 'gone')?.key).toBe('7')
        expect(throughSeriesOf([], null)).toBeUndefined()
    })
})

describe('seeingIn and drawnShapesOf', () => {
    it('shows "What you see" only when chosen and some shape drawn can be looked through', () => {
        expect(seeingIn([group, single], 'see', false)).toBe(true)
        expect(seeingIn([group, single], 'shape', false)).toBe(false)
        expect(seeingIn([group], 'see', false)).toBe(false)
        expect(seeingIn([group], 'see', true)).toBe(true)
    })

    it('draws the means whenever they are asked for', () => {
        const keysOf = (series: readonly RadarSeries[], showMean: boolean): string[] => drawnShapesOf(series, { showMean }).map((item) => item.key)

        expect(keysOf([group, single], true)).toEqual(['beyond', '7'])
        expect(keysOf([group, single], false)).toEqual(['7'])
    })
})

describe('throughGazeOf', () => {
    it('takes a measure’s own gaze, and for a mean the one gaze the filters let through', () => {
        expect(throughGazeOf({ ...single, gaze: 'free' }, ['fixed'])).toBe('free')
        expect(throughGazeOf(group, ['fixed'])).toBe('fixed')
        expect(throughGazeOf(group, [])).toBe('mixed')
        expect(throughGazeOf(group, ['fixed', 'free'])).toBe('mixed')
    })
})

describe('drawnSeriesOf', () => {
    it('draws a group through its mean only when the means are shown', () => {
        expect(drawnSeriesOf([single, group, empty], true).map((item) => item.key)).toEqual(['7', 'beyond'])
        expect(drawnSeriesOf([single, group, empty], false).map((item) => item.key)).toEqual(['7'])
    })

    it('leaves a series’ mean out while the means are hidden', () => {
        const withMean: RadarSeries = { ...single, meanMeasures: vrhpBeyond.measures }

        expect(drawnSeriesOf([withMean], false)[0]?.meanMeasures).toBeNull()
        expect(drawnSeriesOf([withMean], true)[0]?.meanMeasures).toBe(vrhpBeyond.measures)
    })
})

describe('chartCurvesOf', () => {
    const shapes = { eyeMode: 'union', seeing: false, through: undefined } as const

    it('draws each shape filled, as the eye mode shapes it, the visitor’s own dashed', () => {
        const [first, second] = chartCurvesOf([single, own], shapes)

        expect(first).toEqual({
            key: '7',
            colourClass: 'series-1',
            label: 'someone · issue #7',
            drawn: null,
            ...eyeView(atlasBeyond.measures, 'union'),
            filled: true,
            dashed: false,
            emphasised: false,
            mean: false,
        })
        expect(second?.dashed).toBe(true)
        expect(chartCurvesOf([single], { ...shapes, through: '7' })[0]?.emphasised).toBe(false)
        expect(chartCurvesOf([single], { ...shapes, eyeMode: 'left' })[0]?.shape).toBe(atlasBeyond.measures.left)
    })

    it('draws a mean after its series, thinner and without one-eye angles', () => {
        const curves = chartCurvesOf([group, { ...single, meanMeasures: vrhpBeyond.measures, meanLabel: 'someone · mean' }], shapes)

        expect(curves.map((curve) => [curve.key, curve.label, curve.mean, curve.filled])).toEqual([
            ['beyond:mean', 'Beyond · mean (n=2)', true, false],
            ['7', 'someone · issue #7', false, true],
            ['7:mean', 'someone · mean', true, false],
        ])
        expect(curves[0]).toMatchObject({ drawn: null, oneEye: [], emphasised: false, shape: eyeView(vrhpBeyond.measures, 'union').shape })
    })

    it('leaves shapes unfilled under “What you see”, and makes the one looked through stand out', () => {
        const curves = chartCurvesOf([single, own], { eyeMode: 'union', seeing: true, through: '-1' })

        expect(curves.map((curve) => [curve.filled, curve.emphasised])).toEqual([
            [false, false],
            [false, true],
        ])
    })
})

describe('outlinedSeriesOf', () => {
    it('outlines only the series drawn, or one asking to be outlined alone, while outlines are shown', () => {
        const alone: RadarSeries = { ...empty, key: 'alone', outlineAlone: true }
        const series = [single, own, empty, alone]

        expect(outlinedSeriesOf(series, [single], true).map((item) => item.key)).toEqual(['7', 'alone'])
        expect(outlinedSeriesOf(series, [single], false)).toEqual([])
    })
})

describe('chartOutlinesOf', () => {
    const frame = own.rendered

    if (frame === undefined) throw new Error('fixture has no rendered frame')

    it('outlines both eyes’ pictures for union and overlap, one for a single eye', () => {
        expect(chartOutlinesOf([own], 'union')).toEqual([
            {
                key: '-1',
                colourClass: 'series-2',
                outlines: [pictureOutline(frame.left, frame.turn, 'left'), pictureOutline(frame.right, frame.turn, 'right')],
            },
        ])
        expect(chartOutlinesOf([own], 'overlap')[0]?.outlines).toHaveLength(2)
        expect(chartOutlinesOf([own], 'right')[0]?.outlines).toEqual([pictureOutline(frame.right, frame.turn, 'right')])
    })

    it('leaves out a series without a rendered frame, and pictures that are not flat', () => {
        const notFlat = { up: 95, down: 95, left: 95, right: 95 }
        const bent: RadarSeries = { ...own, key: 'bent', rendered: { left: notFlat, right: frame.right, turn: 0 } }
        const flatless: RadarSeries = { ...own, key: 'flatless', rendered: { left: notFlat, right: notFlat, turn: 0 } }

        expect(chartOutlinesOf([group, flatless], 'union')).toEqual([])
        expect(chartOutlinesOf([bent], 'union')[0]?.outlines).toEqual([pictureOutline(frame.right, 0, 'right')])
    })
})

describe('sceneViewOf', () => {
    const through = shapedSeriesOf([own], false)[0]
    const curves = chartCurvesOf([single, own], { eyeMode: 'union', seeing: true, through: '-1' })
    const seeing = { seeing: true, through, curves, scene: 'room', eyeMode: 'union' } as const

    it('shows the scene through the looked-through curve, marking what both eyes see for union', () => {
        expect(sceneViewOf(seeing)).toEqual({ scene: 'room', window: curves[1]?.shape, bothEyes: eyeView(atlasIndex.measures, 'overlap').shape })
        expect(sceneViewOf({ ...seeing, eyeMode: 'overlap' }).bothEyes).toBeNull()
    })

    it('shows no scene while drawing shapes, with nothing to look through, or with its curve not drawn', () => {
        const none = { scene: null, window: null, bothEyes: null }

        expect(sceneViewOf({ ...seeing, seeing: false })).toEqual(none)
        expect(sceneViewOf({ ...seeing, through: undefined })).toEqual(none)
        expect(sceneViewOf({ ...seeing, curves: curves.slice(0, 1) })).toEqual(none)
    })
})

describe('the keys under the chart', () => {
    const curveOf = (shape: ChartCurve['shape'], oneEye: ChartCurve['oneEye'] = []): ChartCurve => ({
        key: 'k',
        colourClass: 'series-1',
        label: '',
        drawn: null,
        shape,
        oneEye,
        filled: true,
        dashed: false,
        emphasised: false,
        mean: false,
    })
    const partial = testHmdQuest.measures.left

    it('explains unmeasured directions when a curve or the both-eyes mark has some', () => {
        expect(showsUnmeasuredIn([curveOf(partial)], null)).toBe(true)
        expect(showsUnmeasuredIn([], partial)).toBe(true)
        expect(showsUnmeasuredIn([], null)).toBe(false)
        expect(showsUnmeasuredIn([curveOf(atlasBeyond.measures.left)], null)).toBe(false)
    })

    it('explains one-eye angles when a curve has some', () => {
        expect(showsOneEyeIn([curveOf(partial, [{ direction: 'up', degrees: 40, eye: 'left' }])])).toBe(true)
        expect(showsOneEyeIn([curveOf(partial)])).toBe(false)
    })

    it('notes where each outline comes from, with how far the model’s units differ', () => {
        const differing: RadarSeries = { ...single, key: 'g', renderedNote: 'Beyond: model average', unitDifference: 4 }

        expect(renderedNotesOf([single, group, differing])).toEqual([
            { key: '7', colourClass: colourClass(1), text: 'someone #7: read from the headset while measuring', unitDifference: null },
            { key: 'g', colourClass: 'series-1', text: 'Beyond: model average', unitDifference: 4 },
        ])
    })
})
