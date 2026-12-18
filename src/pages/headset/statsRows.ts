/**
 * The rows of a headset page's tables of figures: mean, spread, highest and count per direction
 * and eye, per listed figure, and per value of the model's averaged rendered field of view.
 */

import { formatDegrees } from '../../lib/degrees.ts'
import { summarize, type Summary } from '../../lib/fovStats.ts'
import { renderedSummaries, type RenderedAverage, type RenderedValueName } from '../../lib/renderedAverage.ts'
import type { CellStats } from '../../lib/storeSchema.ts'
import { directions, type Direction } from '../../lib/submission.ts'
import type { Messages } from '../../i18n/messages.ts'
import { listedFigures, type ListedFigure } from './listedFigures.ts'

export interface DirectionRow {
    readonly direction: Direction
    /** The left eye's mean, spread, highest and count, then the right eye's. */
    readonly cells: string[]
}

export interface FigureRow {
    readonly figure: ListedFigure
    /** Mean, spread, highest and count. */
    readonly cells: string[]
}

export interface RenderedAverageRow {
    readonly name: RenderedValueName
    readonly meanAndSpread: string
    readonly count: string
    /** The lowest to highest unit; one figure when they agree. */
    readonly range: string
}

type FormatCount = Messages['formatCount']

/** A cell without a figure shows what `formatDegrees` writes for a missing angle, the count's included. */
const statCells = (summary: Summary | undefined, formatCount: FormatCount): string[] => [
    formatDegrees(summary?.mean),
    formatDegrees(summary?.sigma),
    formatDegrees(summary?.highest),
    summary === undefined ? formatDegrees(undefined) : formatCount(summary.count),
]

/** One row per direction either eye has figures for, in the usual order of directions. */
export function directionRowsOf(stats: CellStats, formatCount: FormatCount): DirectionRow[] {
    const leftStats = new Map(Object.entries(stats.left))
    const rightStats = new Map(Object.entries(stats.right))

    return directions.flatMap((direction) => {
        const left = leftStats.get(direction)
        const right = rightStats.get(direction)

        if (left === undefined && right === undefined) return []
        return [
            {
                direction,
                cells: [
                    ...statCells(left === undefined ? undefined : summarize(left), formatCount),
                    ...statCells(right === undefined ? undefined : summarize(right), formatCount),
                ],
            },
        ]
    })
}

/** One row per listed figure the stats carry, in the listed order. */
export function figureRowsOf(stats: CellStats, formatCount: FormatCount): FigureRow[] {
    const byFigure = new Map(Object.entries(stats.figures))

    return listedFigures.flatMap((figure) => {
        const stat = byFigure.get(figure)

        return stat === undefined ? [] : [{ figure, cells: statCells(summarize(stat), formatCount) }]
    })
}

export function renderedAverageRowsOf(average: RenderedAverage, messages: Messages): RenderedAverageRow[] {
    const words = messages.renderedAverage

    return renderedSummaries(average).map(({ name, summary }) => ({
        name,
        meanAndSpread: words.meanAndSpread({ mean: formatDegrees(summary.mean), spread: formatDegrees(summary.sigma) }),
        count: messages.formatCount(summary.count),
        range:
            summary.min === summary.max
                ? formatDegrees(summary.min)
                : words.range({ lowest: formatDegrees(summary.min), highest: formatDegrees(summary.max) }),
    }))
}
