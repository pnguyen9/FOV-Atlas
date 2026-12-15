/**
 * What the radar chart draws from the series, for the radar's settings: each series' shape and
 * mean as curves, the rendered outlines beside them, the scene "What you see" shows through one
 * shape, and the keys and notes under the chart.
 */

import { pictureOutline, type OutlinePoint } from '../../lib/flatPicture.ts'
import { eyeView, type EyeMode, type OneEyeValue } from '../../lib/fovStats.ts'
import { hasUnmeasured } from '../../lib/radarGeometry.ts'
import type { SceneName } from '../../lib/scene.ts'
import type { Eye, EyeMeasure, EyeMeasures, Gaze } from '../../lib/submission.ts'
import { colourClass } from '../seriesColour.ts'
import type { DrawnMeasure, RadarSeries } from './radarSeries.ts'

/** A series as the chart draws it, for one eye mode. */
export interface ChartCurve {
    readonly key: string
    readonly colourClass: string
    readonly label: string
    /** The published measure the shape is, for the legend to name and link. */
    readonly drawn: DrawnMeasure | null
    readonly shape: EyeMeasure
    /** Angles only one eye has, drawn as marked dots beside an either-eye or both-eyes shape. */
    readonly oneEye: readonly OneEyeValue[]
    readonly filled: boolean
    readonly dashed: boolean
    readonly emphasised: boolean
    /** A group's mean: thinner and dash-dotted. */
    readonly mean: boolean
}

/** The outlines of a series' rendered pictures, one per eye shown. */
export interface ChartOutline {
    readonly key: string
    readonly colourClass: string
    readonly outlines: readonly (readonly OutlinePoint[])[]
}

/** A shape drawn, which "What you see" can look through: a series' main shape, or its mean keyed as the mean's curve is. */
export type ShapedSeries = RadarSeries & { readonly measures: EyeMeasures }

/** The key of a series' mean, for its curve and for looking through it. */
const meanKeyOf = (key: string): string => `${key}:mean`

/** Each series' main shape, then its mean when `showMean` asks for the means to be drawn. */
export const shapedSeriesOf = (series: readonly RadarSeries[], showMean: boolean): ShapedSeries[] =>
    series.flatMap((item) => [
        ...(item.measures === null ? [] : [{ ...item, measures: item.measures }]),
        ...(!showMean || item.meanMeasures === null ? [] : [{ ...item, key: meanKeyOf(item.key), name: item.meanLabel, measures: item.meanMeasures }]),
    ])

/** The series "What you see" looks through: the chosen one, or the first with a shape. */
export const throughSeriesOf = (shaped: readonly ShapedSeries[], chosen: string | null): ShapedSeries | undefined =>
    shaped.find((item) => item.key === chosen) ?? shaped[0]

/** Whether "What you see" is shown: chosen, and some shape drawn to look through. */
export const seeingIn = (series: readonly RadarSeries[], view: 'shape' | 'see', showMean: boolean): boolean =>
    view === 'see' && shapedSeriesOf(series, showMean).length > 0

/**
 * Where the eyes looked while measuring the shape looked through: the measure's own gaze, or for a
 * mean the one gaze the filters let through; mixed when they let both through.
 */
export const throughGazeOf = (through: RadarSeries, filterGazes: readonly Gaze[]): Gaze | 'mixed' => {
    if (through.gaze !== null) return through.gaze
    const [only, ...others] = filterGazes

    return only !== undefined && others.length === 0 ? only : 'mixed'
}

/** The series drawn, each with its main shape when it has one and its mean when `showsMeans` asks. */
export const drawnSeriesOf = (series: readonly RadarSeries[], showsMeans: boolean): RadarSeries[] =>
    series.flatMap((item) => {
        const meanMeasures = showsMeans ? item.meanMeasures : null

        return item.measures === null && meanMeasures === null ? [] : [{ ...item, meanMeasures }]
    })

/** The radar options that decide which shapes are drawn. */
export interface DrawnShapeSettings {
    readonly showMean: boolean
}

/** The series the radar draws under `settings`, the one rule for the chart and the lines about its shapes. */
export const drawnShapesOf = (series: readonly RadarSeries[], { showMean }: DrawnShapeSettings): RadarSeries[] => drawnSeriesOf(series, showMean)

interface CurveSettings {
    readonly eyeMode: EyeMode
    /** "What you see" is shown: shapes are left unfilled and the one looked through stands out. */
    readonly seeing: boolean
    /** The key of the series looked through. */
    readonly through: string | undefined
}

/** The drawn series' curves: each main shape, followed by its mean when it has one. */
export function chartCurvesOf(drawn: readonly RadarSeries[], { eyeMode, seeing, through }: CurveSettings): ChartCurve[] {
    return drawn.flatMap((item) => {
        const shared = { colourClass: colourClass(item.colour), dashed: item.dashed === true }
        const main: ChartCurve[] =
            item.measures === null
                ? []
                : [
                    {
                        ...shared,
                        key: item.key,
                        label: item.label,
                        drawn: item.drawn,
                        ...eyeView(item.measures, eyeMode),
                        filled: !seeing,
                        emphasised: seeing && item.key === through,
                        mean: false,
                    },
                ]

        if (item.meanMeasures === null) return main
        const meanKey = meanKeyOf(item.key)
        const meanCurve: ChartCurve = {
            ...shared,
            key: meanKey,
            label: item.meanLabel,
            drawn: null,
            shape: eyeView(item.meanMeasures, eyeMode).shape,
            oneEye: [],
            filled: false,
            emphasised: seeing && meanKey === through,
            mean: true,
        }

        return [...main, meanCurve]
    })
}

/**
 * The series outlined when `showsOutlines` asks: an outline is drawn only next to a shape, so a
 * group with no matching measure has none, unless the series asks to be outlined alone.
 */
export function outlinedSeriesOf(series: readonly RadarSeries[], drawn: readonly RadarSeries[], showsOutlines: boolean): RadarSeries[] {
    if (!showsOutlines) return []
    const drawnKeys = new Set(drawn.map((item) => item.key))

    return series.filter((item) => drawnKeys.has(item.key) || item.outlineAlone === true)
}

/** Union and overlap show both eyes' pictures: their union and overlap are then plain to see. */
const eyesShownBy = (eyeMode: EyeMode): readonly Eye[] => (eyeMode === 'left' || eyeMode === 'right' ? [eyeMode] : ['left', 'right'])

/** The outlined series' rendered pictures, for the eyes the mode shows; a picture without a flat outline is left out. */
export function chartOutlinesOf(outlined: readonly RadarSeries[], eyeMode: EyeMode): ChartOutline[] {
    const eyes = eyesShownBy(eyeMode)

    return outlined.flatMap(({ key, colour, rendered }) => {
        if (rendered === undefined) return []
        const pictures = eyes.flatMap((eye) => {
            const points = pictureOutline(eye === 'left' ? rendered.left : rendered.right, rendered.turn, eye)

            return points === null ? [] : [points]
        })

        return pictures.length === 0 ? [] : [{ key, colourClass: colourClass(colour), outlines: pictures }]
    })
}

/** What the chart draws behind the curves under "What you see"; all null while it draws only shapes. */
export interface SceneView {
    readonly scene: SceneName | null
    /** The shape the scene is seen through. */
    readonly window: EyeMeasure | null
    /** What both eyes see at once, marked over the scene when the mode shows what either eye sees. */
    readonly bothEyes: EyeMeasure | null
}

interface SceneSettings {
    readonly seeing: boolean
    readonly through: ShapedSeries | undefined
    readonly curves: readonly ChartCurve[]
    readonly scene: SceneName
    readonly eyeMode: EyeMode
}

const noScene: SceneView = { scene: null, window: null, bothEyes: null }

/** The scene seen through the looked-through series' curve, as the eye mode shapes it. */
export function sceneViewOf({ seeing, through, curves, scene, eyeMode }: SceneSettings): SceneView {
    const windowShape = curves.find((curve) => curve.key === through?.key)?.shape

    if (!seeing || through === undefined || windowShape === undefined) return noScene
    return { scene, window: windowShape, bothEyes: eyeMode === 'union' ? eyeView(through.measures, 'overlap').shape : null }
}

/** Whether a shape drawn has directions its tool doesn't measure, which the key under the chart then explains. */
export const showsUnmeasuredIn = (curves: readonly ChartCurve[], bothEyes: EyeMeasure | null): boolean =>
    [...curves.map((curve) => curve.shape), bothEyes].some((shape) => shape !== null && hasUnmeasured(shape))

/** Whether a curve has angles only one eye has, which the key under the chart then explains. */
export const showsOneEyeIn = (curves: readonly ChartCurve[]): boolean => curves.some((curve) => curve.oneEye.length > 0)

/** A line under the chart saying where an outlined series' outline comes from. */
export interface RenderedNote {
    readonly key: string
    readonly colourClass: string
    readonly text: string
    /** How far apart units of the series' model are, for a warning; null when there is none. */
    readonly unitDifference: number | null
}

export const renderedNotesOf = (outlined: readonly RadarSeries[]): RenderedNote[] =>
    outlined.flatMap((item) =>
        item.renderedNote === ''
            ? []
            : [{ key: item.key, colourClass: colourClass(item.colour), text: item.renderedNote, unitDifference: item.unitDifference }],)
