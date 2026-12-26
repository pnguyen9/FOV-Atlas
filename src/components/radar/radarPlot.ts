/**
 * Where the radar chart puts what it draws, for one scale: the curves with their dots and labels,
 * the rendered outlines, the scene behind them, and which entry the legend has lit.
 */

import { largestAngle } from '../../lib/fovStats.ts'
import {
    directionPoint,
    outlinePath,
    plotRadius,
    reachOf,
    shapeCurve,
    shapePath,
    shapePoints,
    tooltipBox,
    type CurveSpan,
    type RadialScale,
    type ScreenPoint,
    type ShapePoint,
    type TooltipBox,
} from '../../lib/radarGeometry.ts'
import { photoLimitDegrees, sceneOf, sceneShapes, type SceneShape } from '../../lib/scene.ts'
import { wordsFor, type Messages } from '../../i18n/messages.ts'
import { dotLabel } from '../../i18n/sentences.ts'
import type { ChartCurve, ChartOutline, SceneView } from './radarDrawing.ts'

type RadarWords = Messages['radar']

/** The angle the chart reaches out to, wide enough for every shape, one-eye angle and outline drawn. */
export function chartReachOf(curves: readonly ChartCurve[], outlines: readonly ChartOutline[]): number {
    const outlineDegrees = outlines.flatMap(({ outlines: pictures }) => pictures.flatMap((points) => points.map(({ degrees }) => degrees)))
    const oneEye = curves.flatMap((curve) => curve.oneEye)

    return reachOf(Math.max(largestAngle(curves.map((curve) => curve.shape), oneEye), ...outlineDegrees))
}

/** The label shown beside a dot while it is pointed at, coloured like its curve. */
export interface DotTip {
    readonly colourClass: string
    readonly text: string
    readonly box: TooltipBox
}

export interface DrawnPoint extends ShapePoint {
    readonly tip: DotTip
    /** The dot's accessible title, naming its series. */
    readonly title: string
}

/** An angle only one eye has: a dot with the eye's letter just outside it. */
export interface OneEyeDot {
    readonly key: string
    readonly dot: ScreenPoint
    readonly label: ScreenPoint
    readonly letter: string
    readonly title: string
    readonly tip: DotTip
}

export type DrawnCurve = ChartCurve & {
    readonly path: string
    readonly spans: readonly CurveSpan[]
    readonly points: readonly DrawnPoint[]
    readonly oneEyeDots: readonly OneEyeDot[]
}

/** How far outside its dot the eye letter of a one-eye angle sits. */
export const oneEyeLabelGap = 11

/** Each curve's path, split where measured and unmeasured meet, with its dots and their labels. */
export function drawnCurvesOf(curves: readonly ChartCurve[], scale: RadialScale, words: RadarWords): DrawnCurve[] {
    return curves.map((curve) => {
        const tipAt = (anchor: ScreenPoint, text: string): DotTip => ({ colourClass: curve.colourClass, text, box: tooltipBox(anchor, text) })
        const titleOf = (text: string): string => words.dotTitle({ series: curve.label, dot: text })

        return {
            ...curve,
            ...shapeCurve(curve.shape, scale),
            points: shapePoints(curve.shape, scale).map((point) => {
                const text = dotLabel(words, point.direction, point.degrees)

                return { ...point, tip: tipAt(point, text), title: titleOf(text) }
            }),
            oneEyeDots: curve.oneEye.map(({ eye, direction, degrees }) => {
                const distance = scale(degrees)
                const dot = directionPoint(direction, distance)
                const text = dotLabel(words, direction, degrees, eye)

                return {
                    key: `${eye}-${direction}`,
                    dot,
                    label: directionPoint(direction, distance + oneEyeLabelGap),
                    letter: wordsFor(words.eyeLetters, eye),
                    title: titleOf(text),
                    tip: tipAt(dot, text),
                }
            }),
        }
    })
}

export type DrawnOutline = ChartOutline & { readonly paths: readonly string[] }

export const drawnOutlinesOf = (outlines: readonly ChartOutline[], scale: RadialScale): DrawnOutline[] =>
    outlines.map((outline) => ({ ...outline, paths: outline.outlines.map((points) => outlinePath(points, scale)) }))

/** The highlighted key while something drawn has it: a legend entry can outlive its curve for a moment. */
export function litKeyOf(highlighted: string | null, curves: readonly ChartCurve[], outlines: readonly ChartOutline[]): string | null {
    const drawn = curves.some((curve) => curve.key === highlighted) || outlines.some((outline) => outline.key === highlighted)

    return drawn ? highlighted : null
}

/** The lit entry stands out and every other one fades; with none lit, nothing changes. */
export const litClassOf = (lit: string | null, key: string): { lit: boolean; faded: boolean } => ({
    lit: lit === key,
    faded: lit !== null && lit !== key,
})

/** A sketch scene's shapes on this scale; a scene shown as a picture, or none, has none. */
export function sketchShapesOf(sceneName: SceneView['scene'], scale: RadialScale): readonly SceneShape[] {
    if (sceneName === null) return []
    const scene = sceneOf(sceneName)

    return scene.kind === 'sketch' ? sceneShapes(scene, scale) : []
}

/** What the chart paints behind the curves under "What you see". */
export interface SceneLayer {
    readonly photo: { readonly href: string; readonly radius: number } | null
    readonly shapes: readonly SceneShape[]
    readonly sky: readonly [string, string]
    readonly ground: string
    /** The square around the plot with the window cut out of it, filled even-odd. */
    readonly dimmer: string
    /** What both eyes see at once, drawn over the curves. */
    readonly bothEyes: readonly CurveSpan[]
}

interface SceneLayerSettings {
    readonly view: SceneView
    readonly scale: RadialScale
    /** The scene's sketch on this scale, from `sketchShapesOf`, kept apart so a new window doesn't project it again. */
    readonly sketchShapes: readonly SceneShape[]
    /** Where the site is served from, which a photo's address starts with. */
    readonly baseUrl: string
}

/** The scene seen through the window; null without a scene or a window. */
export function sceneLayerOf({ view, scale, sketchShapes, baseUrl }: SceneLayerSettings): SceneLayer | null {
    if (view.scene === null || view.window === null) return null
    const scene = sceneOf(view.scene)
    const outside = `M${String(-plotRadius)},${String(-plotRadius)}h${String(2 * plotRadius)}v${String(2 * plotRadius)}h${String(-2 * plotRadius)}Z`

    return {
        photo: scene.kind === 'sketch' ? null : { href: `${baseUrl}${scene.photo}`, radius: scale(photoLimitDegrees) },
        shapes: sketchShapes,
        sky: scene.sky,
        ground: scene.ground,
        dimmer: `${outside} ${shapePath(view.window, scale)}`,
        bothEyes: view.bothEyes === null ? [] : shapeCurve(view.bothEyes, scale).spans,
    }
}
