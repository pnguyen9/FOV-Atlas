/**
 * The averaged rendered field of view of a headset model: what the headsets of one model report
 * they draw, averaged over the FOV Atlas measures that read it. These values come from the
 * headsets themselves, not from what anyone saw, so the other tools' views may show them as a
 * reference, turned to their own starting point; they never enter another tool's figures. A VR
 * Headset Picker measure keeps its own link's totals as its own reference.
 *
 * The values follow hmdq's definitions:
 *
 * - Each eye's width and height across the eye's own picture, as VR Headset Picker links give
 *   them too. FOV Atlas edges start straight ahead of the head: a width is the same from both
 *   starting points, a height is turned back to the picture's own by `pictureVertical`.
 * - Both eyes' horizontal and overlap along the head's horizontal plane: the left eye's left edge
 *   plus the right eye's right edge, and the left eye's right edge plus the right eye's left
 *   edge.
 * - Each edge from straight ahead of the head, and the outward turn of the pictures.
 *
 * Driver tuning changes what a headset draws, so tuned measures are left out, and so are units
 * whose rendered field of view is off from their model's (see `unitsNotOff`). Each stat keeps
 * count, sum, sum of squares, minimum and maximum, so files stay combinable and the spread
 * between units can be told.
 */

import type { RenderedFrame } from './ceiling.ts'
import { roundCenti, maximumTotalDegrees } from './degrees.ts'
import { pictureEdges, type EdgeAngles } from './flatPicture.ts'
import { summarize } from './fovStats.ts'
import { isPlainObject, isPositiveCount, oneOf, parseJson } from './json.ts'
import { accumulate, statOf, type Accumulator } from './storeAggregation.ts'
import { dataRoot } from './storeLayout.ts'
import { formatVersion } from './storeSchema.ts'
import { isHeadsetId, maximumCantingDegrees, type Submission } from './submission.ts'

export const renderedPath = (headset: string): string => `${dataRoot}/rendered/${headset}.json`

const perEyeNames = ['leftWidth', 'leftHeight', 'rightWidth', 'rightHeight'] as const
const bothEyeNames = ['horizontal', 'overlap'] as const
const edgeValueNames = [
    'leftEyeLeft',
    'leftEyeRight',
    'leftEyeUp',
    'leftEyeDown',
    'rightEyeLeft',
    'rightEyeRight',
    'rightEyeUp',
    'rightEyeDown',
] as const

export const renderedValueNames = [...perEyeNames, ...bothEyeNames, ...edgeValueNames, 'turn'] as const
export type RenderedValueName = (typeof renderedValueNames)[number]
export type RenderedValues = Partial<Record<RenderedValueName, number>>

const isRenderedValueName = oneOf(renderedValueNames)

/** `count`, `sum` and `sumsq` add up across files; `min` and `max` combine by taking the extreme. */
export interface RenderedStat {
    readonly count: number
    readonly sum: number
    readonly sumsq: number
    readonly min: number
    readonly max: number
}

export interface RenderedAverage {
    readonly version: typeof formatVersion
    readonly headset: string
    /** The measures averaged. */
    readonly count: number
    readonly values: Readonly<Partial<Record<RenderedValueName, RenderedStat>>>
}

/** Whether the measure may enter its model's average: driver tuning may change what is drawn. */
export const entersAverage = (submission: Pick<Submission, 'tuning'>): boolean => !submission.tuning.driverTuned

/** Whether the model's average stands for the measure's headset: at stock, and with no rendered value off from the average. */
export const standsForModel = (submission: Pick<Submission, 'tuning' | 'ceiling'>, average: RenderedAverage | null): boolean =>
    entersAverage(submission) && renderedDifferences(submission, average).length === 0

/**
 * The values a measure adds to its model's average: only FOV Atlas measures read them, and driver
 * tuned ones are left out.
 */
export function renderedValuesOf(submission: Pick<Submission, 'tuning' | 'ceiling'>): RenderedValues {
    const { ceiling } = submission

    if (!entersAverage(submission) || ceiling.source !== 'measured') return {}
    const { left, right, canting: turn } = ceiling
    const heightOf = (edges: EdgeAngles, eye: 'left' | 'right'): number => {
        const { up, down } = pictureEdges(edges, turn, eye)

        return roundCenti(up + down)
    }

    return {
        leftWidth: roundCenti(left.left + left.right),
        leftHeight: heightOf(left, 'left'),
        rightWidth: roundCenti(right.left + right.right),
        rightHeight: heightOf(right, 'right'),
        horizontal: roundCenti(left.left + right.right),
        overlap: roundCenti(left.right + right.left),
        leftEyeLeft: left.left,
        leftEyeRight: left.right,
        leftEyeUp: left.up,
        leftEyeDown: left.down,
        rightEyeLeft: right.left,
        rightEyeRight: right.right,
        rightEyeUp: right.up,
        rightEyeDown: right.down,
        turn,
    }
}

const entriesOf = (values: RenderedValues): [RenderedValueName, number][] => Object.entries(values) as [RenderedValueName, number][]

/** The fewest units of a model among which one can be told apart as off; with two, neither can be. */
const unitsToTellAnomalies = 3

/** The middle of the values, or the mean of the two middle ones. */
function medianOf(values: readonly number[]): number {
    const sorted = [...values].sort((first, second) => first - second)
    const middle = Math.floor(sorted.length / 2)

    const upper = sorted.at(middle) ?? 0

    return sorted.length % 2 === 1 ? upper : ((sorted.at(middle - 1) ?? 0) + upper) / 2
}

/**
 * The units whose rendered field of view is not off: further than `differsFromAverageDegrees` from
 * the model's median in any value, a unit draws a picture too unlike its model's to stand for it.
 * The median is taken so one unit far off can't pull the others away with it.
 */
function unitsNotOff(units: readonly RenderedValues[]): RenderedValues[] {
    if (units.length < unitsToTellAnomalies) return [...units]
    const unitEntries = units.map((unit) => ({ unit, entries: entriesOf(unit) }))
    const valuesByName = new Map<RenderedValueName, number[]>()

    for (const [name, degrees] of unitEntries.flatMap(({ entries }) => entries)) {
        const values = valuesByName.get(name) ?? []

        values.push(degrees)
        valuesByName.set(name, values)
    }

    const medians = new Map([...valuesByName].map(([name, values]) => [name, medianOf(values)]))

    return unitEntries
        .filter(({ entries }) => entries.every(([name, degrees]) => Math.abs(degrees - (medians.get(name) ?? degrees)) <= differsFromAverageDegrees))
        .map(({ unit }) => unit)
}

/**
 * The average of the given measures of one headset model, or null when none of them enters it.
 * A unit whose rendered field of view is off is left out (see `unitsNotOff`). Sums are taken in
 * hundredths of a degree, so they stay exact.
 */
export function renderedAverageOf(headset: string, submissions: readonly Submission[]): RenderedAverage | null {
    const units = unitsNotOff(submissions.map(renderedValuesOf).filter((values) => Object.keys(values).length > 0))
    const accumulators = new Map<RenderedValueName, Accumulator>()

    for (const unit of units) {
        for (const [name, degrees] of entriesOf(unit)) accumulate(accumulators, name, degrees)
    }

    if (units.length === 0) return null
    const values = Object.fromEntries(
        [...accumulators].map(([name, accumulator]) => {
            const { sum, sumsq, max } = statOf(accumulator)

            return [name, { count: accumulator.count, sum, sumsq, min: accumulator.min / 100, max }]
        }),
    )

    return { version: formatVersion, headset, count: units.length, values }
}

export interface RenderedSummary {
    readonly count: number
    readonly mean: number
    /** Population standard deviation: how much the units differ. */
    readonly sigma: number
    readonly min: number
    readonly max: number
}

export function summarizeRendered(stat: RenderedStat): RenderedSummary {
    const { count, mean, sigma } = summarize(stat)

    return { count, mean, sigma, min: stat.min, max: stat.max }
}

/** Each value present, summarized, in the order of `renderedValueNames`. */
export function renderedSummaries(average: RenderedAverage): { readonly name: RenderedValueName; readonly summary: RenderedSummary }[] {
    const stats = new Map(Object.entries(average.values))

    return renderedValueNames.flatMap((name) => {
        const stat = stats.get(name)

        return stat === undefined ? [] : [{ name, summary: summarizeRendered(stat) }]
    })
}

export const renderedMean = (average: RenderedAverage | null | undefined, name: RenderedValueName): number | undefined => {
    const stat = average === null || average === undefined ? undefined : new Map(Object.entries(average.values)).get(name)

    return stat === undefined ? undefined : summarizeRendered(stat).mean
}

/** Above this spread, units of one model are said to differ. */
const unitSpreadDegrees = 2

/**
 * How far apart the units of a model are, when some value spreads by more than
 * `unitSpreadDegrees`: the lowest to highest range of the value that spreads the most. Null when
 * every value stays within it.
 */
export function unitDifference(average: RenderedAverage): number | null {
    const spread = renderedSummaries(average).filter(({ summary }) => summary.sigma > unitSpreadDegrees)
    const widest = spread.reduce<RenderedSummary | null>(
        (worst, { summary }) => (worst === null || summary.sigma > worst.sigma ? summary : worst),
        null,
    )

    return widest === null ? null : widest.max - widest.min
}

/** Further from the model's average than this, a new measure's headset gets a maintainer's look. */
export const differsFromAverageDegrees = 4

export interface RenderedDifference {
    readonly name: RenderedValueName
    readonly value: number
    readonly mean: number
    /** How many measures the mean is taken from. */
    readonly count: number
}

/** The values of a measure further than `differsFromAverageDegrees` from its model's average. */
export function renderedDifferences(submission: Pick<Submission, 'tuning' | 'ceiling'>, average: RenderedAverage | null): RenderedDifference[] {
    if (average === null) return []
    const stats = new Map(Object.entries(average.values))

    return entriesOf(renderedValuesOf(submission)).flatMap(([name, value]) => {
        const stat = stats.get(name)

        if (stat === undefined) return []
        const { mean, count } = summarizeRendered(stat)

        return Math.abs(value - mean) > differsFromAverageDegrees ? [{ name, value, mean, count }] : []
    })
}

/**
 * The model's averaged pictures, as FOV Atlas draws them: each edge's mean from straight ahead
 * of the head, and the mean turn. Undefined unless every edge of both eyes was read.
 */
export function averagedHeadFrame(average: RenderedAverage | null | undefined): RenderedFrame | undefined {
    const mean = (name: RenderedValueName): number | undefined => renderedMean(average, name)
    const edges = (eye: 'leftEye' | 'rightEye'): EdgeAngles | undefined => {
        const [left, right, up, down] = (['Left', 'Right', 'Up', 'Down'] as const).map((edge) => mean(`${eye}${edge}`))

        return left === undefined || right === undefined || up === undefined || down === undefined ? undefined : { left, right, up, down }
    }
    const left = edges('leftEye')
    const right = edges('rightEye')
    const turn = mean('turn')

    return left === undefined || right === undefined || turn === undefined ? undefined : { left, right, turn }
}

/**
 * The same pictures with VR Headset Picker's starting point, the direction each eye's picture faces:
 * the turn removed, so each picture faces straight ahead.
 */
export function averagedPictureFrame(average: RenderedAverage | null | undefined): RenderedFrame | undefined {
    const frame = averagedHeadFrame(average)

    if (frame === undefined) return undefined
    return {
        left: pictureEdges(frame.left, frame.turn, 'left'),
        right: pictureEdges(frame.right, frame.turn, 'right'),
        turn: 0,
    }
}

/** Every stored value is at most a half turn, and a both-eye value adds two of them. */
const maximumDegrees = maximumTotalDegrees

function isRenderedStat(value: unknown, name: RenderedValueName): value is RenderedStat {
    if (!isPlainObject(value) || Object.keys(value).length !== 5) return false
    const { count, sum, sumsq, min, max } = value
    const lowest = name === 'turn' ? -maximumCantingDegrees : 0
    const highest = name === 'turn' ? maximumCantingDegrees : maximumDegrees
    const inRange = (degrees: unknown): degrees is number =>
        typeof degrees === 'number' && Number.isFinite(degrees) && degrees >= lowest && degrees <= highest

    if (!isPositiveCount(count) || !inRange(min) || !inRange(max) || min > max) return false
    // Hundredths of a degree per measure is the most rounding a stored sum can carry.
    const slack = count / 100

    return (
        typeof sum === 'number' &&
        sum >= count * min - slack &&
        sum <= count * max + slack &&
        typeof sumsq === 'number' &&
        Number.isFinite(sumsq) &&
        sumsq >= 0 &&
        sumsq <= count * Math.max(min * min, max * max) + slack * maximumDegrees
    )
}

/**
 * Written only by the submission Action, but the pages compute means, spreads and outlines
 * straight from it, so every number is checked.
 */
export function parseRenderedAverage(json: string, headset: string): RenderedAverage | null {
    const average = parseJson(json)

    if (!isPlainObject(average) || average.version !== formatVersion || average.headset !== headset || !isHeadsetId(headset)) {
        return null
    }
    const { count, values } = average

    if (!isPositiveCount(count) || !isPlainObject(values)) return null
    // Every measure averaged reads every value.
    const valuesValid =
        Object.keys(values).length === renderedValueNames.length &&
        Object.entries(values).every(
            ([name, stat]) =>
                isRenderedValueName(name) && isRenderedStat(stat, name) && stat.count === count,
        )

    return valuesValid && Object.keys(average).length === 4 ? (average as unknown as RenderedAverage) : null
}
