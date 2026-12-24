/**
 * The shapes of the store's files and their versions, their empty values, the key of an
 * aggregate's cells, and the parsers that read the files back. Where each file lives and who
 * reads it is in `storeLayout.ts`.
 */

import type { FigureName } from './figures.ts'
import { isCount, isPlainObject, isPositiveCount, oneOf, parseJson } from './json.ts'
import type { MeasureFigures, Rank, Ranking } from './measureRanking.ts'
import { entriesPerPage, lookupNumberOf } from './storeLayout.ts'
import {
    backgrounds,
    eyeDepths,
    gazes,
    isHeadsetId,
    issueNumberPattern,
    loginPattern,
    noseBridges,
    tools,
    type Background,
    type Direction,
    type EyeDepth,
    type EyeMeasures,
    type Gaze,
    type NoseBridge,
    type Submission,
    type Tool,
} from './submission.ts'

/** The version every data file the store writes carries, aggregates aside. */
export const formatVersion = 1
/** The version of the aggregates, which carry each cell's first measures (see `Leader`). */
export const aggregateVersion = 5

export interface StoredEntry {
    /** The issue author's public GitHub login, shown next to the measure. */
    readonly author: string
    /** When the issue was opened, as GitHub gives it (see `isIssueTimestamp`); left out when not known. */
    readonly created?: string
    readonly submission: Submission
}

const issueTimestampPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/

/**
 * A UTC timestamp to the second as GitHub's API writes it, such as `2026-11-24T09:15:02Z`, naming
 * a day that exists.
 */
export function isIssueTimestamp(value: unknown): value is string {
    if (typeof value !== 'string' || !issueTimestampPattern.test(value)) return false
    const time = Date.parse(value)

    return Number.isFinite(time) && new Date(time).toISOString() === `${value.slice(0, -1)}.000Z`
}

/** The day of an issue timestamp, such as `2026-11-24`. */
export const issueDateOf = (timestamp: string): string => timestamp.slice(0, 'yyyy-mm-dd'.length)

/**
 * Up to `entriesPerPage` entries of one tool and headset. Entries are appended to the last page
 * and keep their page until withdrawn, because the issue lookup names it; higher pages hold later
 * submissions, and a withdrawal leaves a gap on its page.
 */
export interface Page {
    readonly version: typeof formatVersion
    readonly tool: Tool
    readonly headset: string
    readonly page: number
    /** Keyed by issue number. */
    readonly entries: Readonly<Record<string, StoredEntry>>
}

/** A published measure and the issue it was sent in. */
export interface ListedEntry {
    readonly issue: number
    readonly entry: StoredEntry
}

/** A page's measures with their issue numbers. */
export const listedEntriesOf = (page: Page): ListedEntry[] =>
    Object.entries(page.entries).map(([issue, entry]) => ({ issue: Number(issue), entry }))

/** Where an issue's entry is stored. */
export interface Location {
    readonly tool: Tool
    readonly headset: string
    readonly page: number
}

/** The stored issues numbered from `lookup * issuesPerLookup` up to the next lookup. */
export interface IssueLookup {
    readonly version: typeof formatVersion
    readonly lookup: number
    /** Keyed by issue number. */
    readonly issues: Readonly<Record<string, Location>>
}

/**
 * Every published measure of one person, across tools and headsets, so that the site shows them
 * all after reading one small file and the pages it names.
 */
export interface ContributorMeasures {
    readonly version: typeof formatVersion
    /** The login as GitHub spells it on the person's latest stored measure. */
    readonly author: string
    /** Keyed by issue number. */
    readonly measures: Readonly<Record<string, Location>>
}

/** `count`, `sum` and `sumsq` add up across cells; `max` combines by taking the largest. */
export interface Stat {
    readonly count: number
    readonly sum: number
    readonly sumsq: number
    readonly max: number
}

/**
 * The measure that comes first in one ranking (see `measureRanking.ts`), with what the site shows
 * of it, so that it never needs the pages to draw or list it.
 */
export interface Leader {
    readonly issue: number
    readonly author: string
    readonly rank: Rank
    readonly figures: MeasureFigures
    /** Its angles, kept for the highest's first only, which the radar draws whole. */
    readonly measures?: EyeMeasures
}

export type Leaders = Readonly<Partial<Record<Ranking, Leader>>>

export interface CellStats {
    readonly left: Partial<Record<Direction, Stat>>
    readonly right: Partial<Record<Direction, Stat>>
    readonly figures: Partial<Record<FigureName, Stat>>
    /** The first measure of the cell in each ranking its tool has; combines by taking the first of them. */
    readonly leaders: Leaders
}

export interface Aggregate {
    readonly version: typeof aggregateVersion
    readonly tool: Tool
    readonly headset: string
    readonly count: number
    /** Keyed by `cellKey`. */
    readonly cells: Readonly<Record<string, CellStats>>
}

export interface HeadsetSummary {
    readonly count: number
    /** Pages `0` to `pages - 1` all exist; the last one is never empty. */
    readonly pages: number
}

export interface DataIndex {
    readonly version: typeof formatVersion
    /** Per tool and headset; only headsets with stored submissions are listed. */
    readonly headsets: Readonly<Partial<Record<Tool, Readonly<Record<string, HeadsetSummary>>>>>
    /**
     * The headsets with an averaged rendered field of view (see `renderedAverage.ts`) and how many
     * measures it pools. Left out while there is none.
     */
    readonly rendered?: Readonly<Record<string, number>>
}

export const tunings = ['stock', 'modded', 'tuned', 'both'] as const
export type Tuning = (typeof tunings)[number]

export function tuningOf({ tuning }: Submission): Tuning {
    if (tuning.physicallyModded) return tuning.driverTuned ? 'both' : 'modded'
    return tuning.driverTuned ? 'tuned' : 'stock'
}

/** `<eye depth>|<nose bridge>|<tuning>|<gaze>|<background>` */
export function cellKey(submission: Submission): string {
    return [submission.face.eyeDepth, submission.face.noseBridge, tuningOf(submission), submission.gaze, submission.background].join('|')
}

export interface CellKeyParts {
    readonly eyeDepth: EyeDepth
    readonly noseBridge: NoseBridge
    readonly tuning: Tuning
    readonly gaze: Gaze
    readonly background: Background
}

const isEyeDepth = oneOf(eyeDepths)
const isNoseBridge = oneOf(noseBridges)
const isTuning = oneOf(tunings)
const isGaze = oneOf(gazes)
const isBackground = oneOf(backgrounds)

/** The soft filter values a `cellKey` names, or null for a key `cellKey` can't build. */
export function cellKeyParts(key: string): CellKeyParts | null {
    const parts = key.split('|')
    const [eyeDepth, noseBridge, tuning, gaze, background] = parts

    if (
        parts.length !== 5 ||
        !isEyeDepth(eyeDepth) ||
        !isNoseBridge(noseBridge) ||
        !isTuning(tuning) ||
        !isGaze(gaze) ||
        !isBackground(background)
    ) {
        return null
    }
    return { eyeDepth, noseBridge, tuning, gaze, background }
}

export const emptyPage = (tool: Tool, headset: string, page: number): Page => ({
    version: formatVersion,
    tool,
    headset,
    page,
    entries: {},
})
export const emptyLookup = (lookup: number): IssueLookup => ({ version: formatVersion, lookup, issues: {} })
/** The figures of a headset with no published measure of the tool. */
export const emptyAggregate = (tool: Tool, headset: string): Aggregate => ({ version: aggregateVersion, tool, headset, count: 0, cells: {} })
export const emptyIndex = (): DataIndex => ({ version: formatVersion, headsets: {} })
export const emptyContributor = (author: string): ContributorMeasures => ({ version: formatVersion, author, measures: {} })

/** Pages are written only by the submission Action, so this checks the frame, not each value. */
export function parsePage(json: string, tool: Tool, headset: string, pageNumber: number): Page | null {
    const page = parseJson(json) as Partial<Page> | null | undefined

    if (page?.version !== formatVersion || page.tool !== tool || page.headset !== headset || page.page !== pageNumber) return null
    const entries: unknown = page.entries

    if (!isPlainObject(entries)) return null
    const entriesValid = Object.entries(entries as Record<string, Partial<StoredEntry> | null>).every(
        ([issue, entry]) =>
            issueNumberPattern.test(issue) &&
            typeof entry?.author === 'string' &&
            (entry.created === undefined || isIssueTimestamp(entry.created)) &&
            entry.submission?.tool === tool &&
            entry.submission.headset === headset,
    )

    return entriesValid && Object.keys(entries).length <= entriesPerPage ? (page as Page) : null
}

/**
 * Lookups are written only by the submission Action, but every location in one becomes a file
 * path, so each is checked in full: a known tool, a valid headset id, a page number, and an issue
 * that belongs in this lookup.
 */
export function parseLookup(json: string, lookupNumber: number): IssueLookup | null {
    const lookup = parseJson(json) as Partial<IssueLookup> | null | undefined

    if (lookup?.version !== formatVersion || lookup.lookup !== lookupNumber) return null
    const issues: unknown = lookup.issues

    if (!isPlainObject(issues)) return null
    const issuesValid = Object.entries(issues).every(
        ([issue, location]) => issueNumberPattern.test(issue) && lookupNumberOf(Number(issue)) === lookupNumber && isLocation(location),
    )

    return issuesValid ? (lookup as IssueLookup) : null
}

function isLocation(value: unknown): value is Location {
    if (!isPlainObject(value) || Object.keys(value).length !== 3) return false
    const { tool, headset, page } = value

    return tools.includes(tool as Tool) && typeof headset === 'string' && isHeadsetId(headset) && isCount(page)
}

/** A person never sends anywhere near this many measures; caps the pages one file makes the site load. */
export const maximumContributorMeasures = 1000

/**
 * Read by the Action and by the site, which loads the pages it names, so every location is
 * checked in full, and the file must belong to `login` in any spelling.
 */
export function parseContributor(json: string, login: string): ContributorMeasures | null {
    const contributor = parseJson(json) as Partial<ContributorMeasures> | null | undefined

    if (contributor?.version !== formatVersion || Object.keys(contributor).length !== 3) return null
    const { author, measures } = contributor

    if (typeof author !== 'string' || !loginPattern.test(author) || author.toLowerCase() !== login.toLowerCase()) return null

    if (!isPlainObject(measures)) return null
    const entries = Object.entries(measures)
    const measuresValid = entries.every(([issue, location]) => issueNumberPattern.test(issue) && isLocation(location))

    return measuresValid && entries.length <= maximumContributorMeasures ? (contributor as ContributorMeasures) : null
}

/** The index names the headset files to read, so its ids and numbers are checked in full. */
export function parseIndex(json: string): DataIndex | null {
    const index = parseJson(json) as Partial<DataIndex> | null | undefined
    const headsets: unknown = index?.headsets

    if (index?.version !== formatVersion || !isPlainObject(headsets)) return null
    const rendered: unknown = index.rendered

    if (
        rendered !== undefined &&
        !(isPlainObject(rendered) && Object.entries(rendered).every(([headset, count]) => isHeadsetId(headset) && isPositiveCount(count)))
    ) {
        return null
    }
    const headsetsValid = Object.entries(headsets).every(
        ([tool, summaries]) =>
            tools.includes(tool as Tool) &&
            isPlainObject(summaries) &&
            Object.entries(summaries).every(
                ([headset, summary]) =>
                    isHeadsetId(headset) &&
                    isPlainObject(summary) &&
                    isPositiveCount(summary.count) &&
                    isPositiveCount(summary.pages),
            ),
    )

    return headsetsValid ? (index as DataIndex) : null
}

/** The headsets measured with a tool and their summaries; empty when the tool has none. */
export function headsetsOf(index: DataIndex, tool: Tool): ReadonlyMap<string, HeadsetSummary> {
    return new Map(Object.entries(new Map(Object.entries(index.headsets)).get(tool) ?? {}))
}
