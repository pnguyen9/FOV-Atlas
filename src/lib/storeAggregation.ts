/**
 * A headset's aggregate, built from all its pages. It is split into cells, one per combination of
 * the soft filters with a closed set of values (face fit, tuning, gaze, background). Each cell keeps count,
 * sum, sum of squares and max per direction and per figure (`figuresOf`), so the site combines any
 * selection of cells into a mean, a spread and a maximum without the raw values. Each cell also
 * keeps its first measure in every ranking (`measureRanking.ts`), and the first of a selection is
 * the first of its cells' firsts, so the site shows one whole measure as the highest without
 * loading the pages.
 */

import { toCenti } from './degrees.ts'
import { figuresOf } from './figures.ts'
import { isAhead, ranksOf, type Rank, type Ranking } from './measureRanking.ts'
import {
    aggregateVersion,
    cellKey,
    listedEntriesOf,
    type Aggregate,
    type CellStats,
    type Leader,
    type ListedEntry,
    type Page,
    type Stat,
} from './storeSchema.ts'
import type { Tool } from './submission.ts'
import { byKey } from './storeUpdates.ts'

/** Running sums of one value in hundredths of a degree (see `toCenti`), so that they stay exact. */
export interface Accumulator {
    count: number
    sum: number
    sumsq: number
    min: number
    max: number
}

export function accumulate<Key>(accumulators: Map<Key, Accumulator>, key: Key, degrees: number): void {
    const centi = toCenti(degrees)
    const accumulator = accumulators.get(key) ?? { count: 0, sum: 0, sumsq: 0, min: centi, max: centi }

    accumulator.count += 1
    accumulator.sum += centi
    accumulator.sumsq += centi * centi
    accumulator.min = Math.min(accumulator.min, centi)
    accumulator.max = Math.max(accumulator.max, centi)
    accumulators.set(key, accumulator)
}

/** The accumulated value back in degrees; its lowest is `accumulator.min / 100` for files that keep it. */
export const statOf = ({ count, sum, sumsq, max }: Accumulator): Stat => ({ count, sum: sum / 100, sumsq: sumsq / 10_000, max: max / 100 })

function statsOf(accumulators: Map<string, Accumulator>, prefix: string): Record<string, Stat> {
    return Object.fromEntries(
        [...accumulators].filter(([key]) => key.startsWith(prefix)).map(([key, accumulator]) => [key.slice(prefix.length), statOf(accumulator)]),
    )
}

/** Of two leaders of the same ranking, the one that comes first. */
export const firstLeader = (first: Leader | undefined, second: Leader): Leader =>
    first === undefined || isAhead(second, first) ? second : first

function cellOf(entries: readonly ListedEntry[]): CellStats {
    const accumulators = new Map<string, Accumulator>()
    const leaders = new Map<Ranking, Leader>()
    const add = (prefix: string, values: Readonly<Record<string, number>>): void => {
        for (const [key, degrees] of Object.entries(values)) accumulate(accumulators, `${prefix}${key}`, degrees)
    }

    for (const { issue, entry } of entries) {
        const { submission, author } = entry
        const figures = figuresOf(submission)

        add('left:', submission.measures.left)
        add('right:', submission.measures.right)
        add('figure:', figures)

        for (const [ranking, rank] of Object.entries(ranksOf(submission.tool, figures, submission.measures)) as [Ranking, Rank][]) {
            const leader: Leader = { issue, author, rank, figures, ...(ranking === 'highest' ? { measures: submission.measures } : {}) }

            leaders.set(ranking, firstLeader(leaders.get(ranking), leader))
        }
    }
    return {
        left: statsOf(accumulators, 'left:'),
        right: statsOf(accumulators, 'right:'),
        figures: statsOf(accumulators, 'figure:'),
        leaders: Object.fromEntries(leaders),
    }
}

/** Rebuilt from all of a headset's pages on every change: a maximum cannot be taken back out. */
export function aggregatePages(tool: Tool, headset: string, pages: readonly Page[]): Aggregate {
    const groups = new Map<string, ListedEntry[]>()
    const entries = pages.flatMap(listedEntriesOf)

    for (const listed of entries) {
        const key = cellKey(listed.entry.submission)
        const group = groups.get(key)

        if (group === undefined) groups.set(key, [listed])
        else group.push(listed)
    }
    const cells = Object.fromEntries(
        [...groups].sort(byKey).map(([key, group]) => [key, cellOf(group)]),
    )

    return { version: aggregateVersion, tool, headset, count: entries.length, cells }
}
