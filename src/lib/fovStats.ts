/**
 * The figures the compare pages show: from a headset's aggregate (see `storeAggregation.ts`) for
 * everyone who matches the filters, or from a single measure. Every function takes one tool's
 * data at a time; nothing here combines measures of different tools.
 */

import { rankingNames, type FigureValues, type Ranking } from './measureRanking.ts'
import {
    angleOriginOf,
    directions,
    measuresBothEyesAtOnce,
    type Direction,
    type Eye,
    type EyeDepth,
    type EyeMeasure,
    type EyeMeasures,
    type Gaze,
    type NoseBridge,
    type Submission,
    type Tool,
} from './submission.ts'
import { cellKey, cellKeyParts, type Aggregate, type CellStats, type Leaders, type Stat, type Tuning } from './storeSchema.ts'
import { figuresOf, type FigureName } from './figures.ts'
import { firstLeader } from './storeAggregation.ts'
import { bothEyesShape } from './viewArea.ts'

/** The soft filters: an empty list accepts any value, several values accept any of them. */
export interface FilterChoices {
    eyeDepth: EyeDepth[]
    noseBridge: NoseBridge[]
    tuning: Tuning[]
    gaze: Gaze[]
}
export type Filters = { readonly [Group in keyof FilterChoices]: readonly FilterChoices[Group][number][] }

/** Filters letting every measure through. */
export const noFilters = (): FilterChoices => ({ eyeDepth: [], noseBridge: [], tuning: [], gaze: [] })

/** Whether any filter group holds a choice, so some measures may be hidden. */
export const filtersActive = (filters: Filters): boolean => Object.values(filters).some((chosen) => chosen.length > 0)

/** What the filter panel says it lets through: of the shown headsets' measures with the tool, how many match. */
export interface FilterCounts {
    readonly matching: number
    readonly total: number
    readonly toolName: string
}

/**
 * A filter group's values once `value` is ticked or unticked. Ticking every one of the group's
 * `choices` accepts any value, so it gives the empty list that means the same.
 */
export function toggledChoice<Value extends string>(chosen: readonly Value[], value: Value, choices: readonly Value[]): Value[] {
    const next = chosen.includes(value) ? chosen.filter((item) => item !== value) : [...chosen, value]

    return choices.every((choice) => next.includes(choice)) ? [] : next
}

const allows = (chosen: readonly string[], value: string): boolean => chosen.length === 0 || chosen.includes(value)

/** Whether an aggregate cell, keyed as `cellKey` builds it, passes every filter group. */
export function cellMatches(key: string, filters: Filters): boolean {
    const parts = cellKeyParts(key)

    return (
        parts !== null &&
    allows(filters.eyeDepth, parts.eyeDepth) &&
    allows(filters.noseBridge, parts.noseBridge) &&
    allows(filters.tuning, parts.tuning) &&
    allows(filters.gaze, parts.gaze)
    )
}

export const submissionMatches = (submission: Submission, filters: Filters): boolean => cellMatches(cellKey(submission), filters)

function addStat(first: Stat | undefined, second: Stat): Stat {
    if (first === undefined) return second
    return {
        count: first.count + second.count,
        sum: first.sum + second.sum,
        sumsq: first.sumsq + second.sumsq,
        max: Math.max(first.max, second.max),
    }
}

function addGroup<Key extends string>(
    total: Partial<Record<Key, Stat>>,
    group: Partial<Record<Key, Stat>>,
): Partial<Record<Key, Stat>> {
    const sums = new Map<string, Stat>(Object.entries(total) as [Key, Stat][])

    for (const [key, stat] of Object.entries(group) as [Key, Stat][]) sums.set(key, addStat(sums.get(key), stat))
    return Object.fromEntries(sums) as Partial<Record<Key, Stat>>
}

/** Every submission adds to each direction its tool requires, so the largest count is the cell's. */
function cellCount(cell: CellStats): number {
    const stats = [...Object.values(cell.left), ...Object.values(cell.right)]

    return Math.max(0, ...stats.map((stat) => stat.count))
}

function addLeaders(total: Leaders, cell: Leaders): Leaders {
    const firsts = new Map(Object.entries(total) as [Ranking, NonNullable<Leaders[Ranking]>][])

    for (const [ranking, leader] of Object.entries(cell) as [Ranking, NonNullable<Leaders[Ranking]>][]) {
        firsts.set(ranking, firstLeader(firsts.get(ranking), leader))
    }
    return Object.fromEntries(firsts)
}

const emptyStats = (): CellStats => ({ left: {}, right: {}, figures: {}, leaders: {} })

export interface Combined {
    readonly count: number
    readonly stats: CellStats
}

/** The cells of one aggregate that pass the filters, added up. */
export function combineCells(aggregate: Aggregate, filters: Filters): Combined {
    let stats = emptyStats()
    let count = 0

    for (const [key, cell] of Object.entries(aggregate.cells)) {
        if (!cellMatches(key, filters)) continue
        count += cellCount(cell)
        stats = {
            left: addGroup(stats.left, cell.left),
            right: addGroup(stats.right, cell.right),
            figures: addGroup(stats.figures, cell.figures),
            leaders: addLeaders(stats.leaders, cell.leaders),
        }
    }
    return { count, stats }
}

/** The issue of the highest measure among the combined cells; undefined when they hold none. */
export const highestIssueOf = (combined: Combined | null | undefined): number | undefined =>
    combined !== null && combined !== undefined && combined.count > 0 ? combined.stats.leaders.highest?.issue : undefined

export interface Summary {
    readonly count: number
    readonly mean: number
    /** Population standard deviation: the spread of the measures themselves. */
    readonly sigma: number
    readonly highest: number
}

export function summarize(stat: Stat): Summary {
    const mean = stat.sum / stat.count
    // Rounding in the stored sums can push a zero variance slightly below zero.
    const variance = Math.max(0, stat.sumsq / stat.count - mean * mean)

    return { count: stat.count, mean, sigma: Math.sqrt(variance), highest: stat.max }
}

/** One eye's largest or mean angle in each direction measured, each direction on its own. */
export function eyeShape(stats: Partial<Record<Direction, Stat>>, statistic: 'max' | 'mean'): EyeMeasure {
    const byDirection = new Map(Object.entries(stats))

    return Object.fromEntries(
        directions.flatMap((direction) => {
            const stat = byDirection.get(direction)

            if (stat === undefined) return []
            const summary = summarize(stat)

            return [[direction, statistic === 'max' ? summary.highest : summary.mean]]
        }),
    )
}

/** The mean shape of both eyes. */
export const meanShapeOf = (stats: CellStats): EyeMeasures => ({
    left: eyeShape(stats.left, 'mean'),
    right: eyeShape(stats.right, 'mean'),
})

/**
 * For each ranking (see `measureRanking.ts`), the figures of the measure leading it: the highest
 * measure, and the one measure both halves of each pair of eye figures come from. A ranking is
 * missing when no measure has it.
 */
export type RankingSources = ReadonlyMap<Ranking, FigureValues>

/** The eye choices offered to visitors. */
export type EyeChoice = 'left' | 'right' | 'union' | 'overlap'
/**
 * How the radar shows the eyes: a choice, or `together` for a tool measuring both eyes at once,
 * which has each eye's outer edge on that eye's side only, so both belong to the one shape.
 */
export type EyeMode = EyeChoice | 'together'

export function eyeModeFor(tool: Tool, choice: EyeChoice): EyeMode {
    return measuresBothEyesAtOnce(tool) ? 'together' : choice
}

/** An angle measured on one eye only, which either eye and both eyes leave out of their shape. */
export interface OneEyeValue {
    readonly eye: Eye
    readonly direction: Direction
    readonly degrees: number
}

/** What an eye mode shows: the shape, and the angles beside it that only one eye has. */
export interface EyeView {
    readonly shape: EyeMeasure
    readonly oneEye: readonly OneEyeValue[]
}

/**
 * What one eye, either eye (union: the farther of the two in each direction) or both eyes at once
 * (overlap: the nearer) see. Union and overlap take only the directions measured on both eyes: an
 * angle one eye alone has says nothing about the other eye, so it is set beside the shape.
 * Together takes the farther of the two as union does, and an angle one eye alone has joins the
 * shape.
 */
export function eyeView(measures: EyeMeasures, mode: EyeMode): EyeView {
    if (mode === 'left') return { shape: measures.left, oneEye: [] }

    if (mode === 'right') return { shape: measures.right, oneEye: [] }
    const leftAngles = new Map(Object.entries(measures.left))
    const rightAngles = new Map(Object.entries(measures.right))
    const oneEye = directions.flatMap((direction): OneEyeValue[] => {
        const leftDegrees = leftAngles.get(direction)
        const rightDegrees = rightAngles.get(direction)

        if (leftDegrees !== undefined && rightDegrees !== undefined) return []

        if (leftDegrees !== undefined) return [{ eye: 'left', direction, degrees: leftDegrees }]
        return rightDegrees === undefined ? [] : [{ eye: 'right', direction, degrees: rightDegrees }]
    })

    if (mode !== 'together') return { shape: bothEyesShape(measures, mode), oneEye }
    const oneEyeShape = Object.fromEntries(oneEye.map(({ direction, degrees }) => [direction, degrees]))

    return { shape: { ...bothEyesShape(measures, 'union'), ...oneEyeShape }, oneEye: [] }
}

/** The diagonals pointing away from the nose: where the widest corner of each eye's view lies. */
const outerDiagonals = { left: ['up-left', 'down-left'], right: ['up-right', 'down-right'] } as const

function highestOf(values: readonly (number | undefined)[]): number | undefined {
    const present = values.filter((value) => value !== undefined)

    return present.length === 0 ? undefined : Math.max(...present)
}

export interface Figures {
    readonly count: number
    /** The figures the measures' tool has, as `figuresOf` in `figures.ts` works them out. */
    readonly summaries: Readonly<Partial<Record<FigureName, Summary>>>
    /**
     * The highest diagonal: corner to corner across both eyes (the `diagonal` figure) for the tools
     * that have it; for VR Headset Picker, which measures one corner of each eye from that eye's
     * own centre, the highest angle toward an outer corner of either eye.
     */
    readonly diagonal: number | undefined
    /** Mean overlap as a share of mean horizontal, in percent. */
    readonly overlapShare: number | undefined
    /** The measure leading each ranking, so both eyes of a pair are one person's. */
    readonly sources: RankingSources
}

function figuresFrom(
    count: number,
    summaries: Readonly<Partial<Record<FigureName, Summary>>>,
    outerDiagonal: number | undefined,
    sources: RankingSources,
): Figures {
    const { horizontal, overlap, diagonal } = summaries
    const overlapShare = horizontal === undefined || overlap === undefined ? undefined : (overlap.mean / horizontal.mean) * 100

    return { count, summaries, diagonal: diagonal === undefined ? outerDiagonal : diagonal.highest, overlapShare, sources }
}

function outerDiagonalOf(left: EyeMeasure, right: EyeMeasure): number | undefined {
    const leftAngles = new Map(Object.entries(left))
    const rightAngles = new Map(Object.entries(right))

    return highestOf([
        ...outerDiagonals.left.map((direction) => leftAngles.get(direction)),
        ...outerDiagonals.right.map((direction) => rightAngles.get(direction)),
    ])
}

/** VR Headset Picker's diagonal, for the tools whose angles start at the centre of each eye's picture: none for the others. */
const outerDiagonalFor = (tool: Tool, left: EyeMeasure, right: EyeMeasure): number | undefined =>
    angleOriginOf(tool) === 'picture' ? outerDiagonalOf(left, right) : undefined

/** A group's figures for its tool, with the figures of the measure leading each ranking. */
export function figuresOfCombined({ count, stats }: Combined, tool: Tool): Figures {
    const summaries = Object.fromEntries(Object.entries(stats.figures).map(([figure, stat]) => [figure, summarize(stat)]))
    const leaders = new Map(Object.entries(stats.leaders))
    const sources = new Map(
        rankingNames.flatMap((ranking) => {
            const leader = leaders.get(ranking)

            return leader === undefined ? [] : [[ranking, new Map(Object.entries(leader.figures))] as const]
        }),
    )

    return figuresFrom(count, summaries, outerDiagonalFor(tool, eyeShape(stats.left, 'max'), eyeShape(stats.right, 'max')), sources)
}

/** The same figures for one measure, its own values standing as highest and mean and as every ranking's leader. */
export function figuresOfMeasure(submission: Pick<Submission, 'tool' | 'measures' | 'ceiling'>): Figures {
    const own = Object.entries(figuresOf(submission))
    const summaries = Object.fromEntries(own.map(([figure, value]) => [figure, { count: 1, mean: value, sigma: 0, highest: value }]))
    const values = new Map(own)
    const sources = new Map(rankingNames.map((ranking) => [ranking, values]))

    return figuresFrom(1, summaries, outerDiagonalFor(submission.tool, submission.measures.left, submission.measures.right), sources)
}

/** The largest angle in a set of shapes and lone angles, to size the chart that draws them. */
export function largestAngle(shapes: readonly EyeMeasure[], oneEye: readonly OneEyeValue[] = []): number {
    return Math.max(0, ...shapes.flatMap((shape) => Object.values(shape)), ...oneEye.map(({ degrees }) => degrees))
}
