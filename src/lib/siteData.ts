/**
 * The site's data, read from the published files (see `storeSchema.ts`).
 *
 * The files are written by the submission Action, but whatever the browser receives is checked
 * again before use: its size (in `publishedFiles.ts`), and the frame and every number the pages
 * compute with. A file that fails a check is refused as a whole. Before the first measure is
 * accepted the site has no data at all, and a missing index simply means an empty site.
 */

import { isCount, isFiniteNumber, isPlainObject, isPositiveCount, parseJson } from './json.ts'
import { aggregatePath, contributorPath, dataRoot, indexPath, pagePath } from './storeLayout.ts'
import {
    aggregateVersion,
    cellKeyParts,
    emptyAggregate,
    emptyIndex,
    headsetsOf,
    parseContributor,
    parseIndex,
    parsePage,
    type Aggregate,
    type CellStats,
    type DataIndex,
    type Leader,
    type ListedEntry,
    type Location,
    type Page,
    type Stat,
    type StoredEntry,
} from './storeSchema.ts'
import { maximumRadialDegrees, maximumTotalDegrees } from './degrees.ts'
import { figureNames, signedFigures, type FigureName } from './figures.ts'
import { rankingsFor } from './measureRanking.ts'
import type { Loaded, PublishedFiles } from './publishedFiles.ts'
import { parseRenderedAverage, renderedPath, type RenderedAverage } from './renderedAverage.ts'
import { directions, isEyeShape, isHeadsetId, loginPattern, tools, type Tool } from './submission.ts'

/** `public/`, which the build copies to the site's root. */
const publishedPrefix = dataRoot.slice(0, dataRoot.lastIndexOf('/') + 1)

/** The path below the site root of a store path below `public/`. */
export const publishedPath = (storePath: string): string => storePath.slice(publishedPrefix.length)

/** Every stored angle is at most a half turn, and figures add two of them. */
const maximumStatDegrees = maximumTotalDegrees

const badRequest = { ok: false, error: 'bad-request' } as const

function checked<Value>(loaded: Loaded<string>, parse: (json: string) => Value | null): Loaded<Value> {
    if (!loaded.ok) return loaded
    const value = parse(loaded.value)

    return value === null ? { ok: false, error: 'invalid' } : { ok: true, value }
}

/** One of a person's published measures, with the tool and headset it is listed under. */
export interface ContributorEntry extends ListedEntry {
    readonly tool: Tool
    readonly headset: string
}

/** The site's data files, each checked in full; a request that names no possible file fetches nothing. */
export interface DataSource {
    /** The list of headsets with measures, per tool; empty while nothing is published. */
    readonly loadIndex: () => Promise<Loaded<DataIndex>>
    readonly loadAggregate: (tool: Tool, headset: string) => Promise<Loaded<Aggregate>>
    /**
     * The figures of a headset with one tool: its aggregate, or an empty one, loaded from nowhere,
     * when the index lists no published measure of it.
     */
    readonly loadFigures: (dataIndex: DataIndex, tool: Tool, headset: string) => Promise<Loaded<Aggregate>>
    /**
     * A headset model's averaged rendered field of view (see `renderedAverage.ts`); null when the
     * index lists none. A file pooling another number of measures than the index says is refused.
     */
    readonly loadRenderedAverage: (index: DataIndex, headset: string) => Promise<Loaded<RenderedAverage | null>>
    readonly loadPage: (tool: Tool, headset: string, page: number) => Promise<Loaded<Page>>
    /**
     * Every published measure of one GitHub login, newest first, read from the person's contributor
     * file and the pages it names; empty when the person has none. A page that lacks a measure the
     * file lists, or names someone else as its author, makes the whole answer invalid.
     */
    readonly loadContributorEntries: (login: string) => Promise<Loaded<ContributorEntry[]>>
}

const pageKey = ({ tool, headset, page }: Location): string => `${tool}/${headset}/${String(page)}`

export function createDataSource(files: PublishedFiles): DataSource {
    const loadText = (storePath: string): Promise<Loaded<string>> => files.load(publishedPath(storePath))

    async function loadRenderedAverage(index: DataIndex, headset: string): Promise<Loaded<RenderedAverage | null>> {
        if (!isHeadsetId(headset)) return badRequest
        const listed = new Map(Object.entries(index.rendered ?? {})).get(headset)

        if (listed === undefined) return { ok: true, value: null }
        return checked(await loadText(renderedPath(headset)), (json) => {
            const average = parseRenderedAverage(json, headset)

            return average?.count === listed ? average : null
        })
    }

    async function loadIndex(): Promise<Loaded<DataIndex>> {
        const loaded = await loadText(indexPath)

        if (!loaded.ok && loaded.error === 'not-found') return { ok: true, value: emptyIndex() }
        return checked(loaded, parseIndex)
    }

    async function loadAggregate(tool: Tool, headset: string): Promise<Loaded<Aggregate>> {
        if (!tools.includes(tool) || !isHeadsetId(headset)) return badRequest
        return checked(await loadText(aggregatePath(tool, headset)), (json) => parseAggregate(json, tool, headset))
    }

    async function loadFigures(dataIndex: DataIndex, tool: Tool, headset: string): Promise<Loaded<Aggregate>> {
        if (!headsetsOf(dataIndex, tool).has(headset)) return { ok: true, value: emptyAggregate(tool, headset) }
        return loadAggregate(tool, headset)
    }

    async function loadPage(tool: Tool, headset: string, page: number): Promise<Loaded<Page>> {
        if (!tools.includes(tool) || !isHeadsetId(headset) || !isCount(page)) return badRequest
        return checked(await loadText(pagePath(tool, headset, page)), (json) => parsePage(json, tool, headset, page))
    }

    async function loadContributorEntries(login: string): Promise<Loaded<ContributorEntry[]>> {
        if (!loginPattern.test(login)) return badRequest
        const loadedFile = await loadText(contributorPath(login))

        if (!loadedFile.ok && loadedFile.error === 'not-found') return { ok: true, value: [] }
        const contributor = checked(loadedFile, (json) => parseContributor(json, login))

        if (!contributor.ok) return contributor
        const locations = Object.entries(contributor.value.measures)
        const distinctLocations = [...new Map(locations.map(([, location]) => [pageKey(location), location])).values()]
        const loadedPages = await Promise.all(distinctLocations.map(({ tool, headset, page }) => loadPage(tool, headset, page)))
        const entriesByPage = new Map<string, Map<string, StoredEntry>>()

        for (const loadedPage of loadedPages) {
            if (!loadedPage.ok) return loadedPage
            entriesByPage.set(pageKey(loadedPage.value), new Map(Object.entries(loadedPage.value.entries)))
        }
        const entries: ContributorEntry[] = []

        for (const [issue, location] of locations) {
            const entry = entriesByPage.get(pageKey(location))?.get(issue)

            if (entry?.author.toLowerCase() !== login.toLowerCase()) return { ok: false, error: 'invalid' }
            entries.push({ issue: Number(issue), entry, tool: location.tool, headset: location.headset })
        }
        return { ok: true, value: entries.sort((first, second) => second.issue - first.issue) }
    }

    return { loadIndex, loadAggregate, loadFigures, loadRenderedAverage, loadPage, loadContributorEntries }
}

/** Within `limit` of zero, on both sides when `signed`. */
const isDegrees = (value: unknown, limit: number, signed = false): value is number =>
    isFiniteNumber(value) && value >= (signed ? -limit : 0) && value <= limit

function isStat(value: unknown, signed: boolean): value is Stat {
    if (!isPlainObject(value) || Object.keys(value).length !== 4) return false
    const { count, sum, sumsq, max } = value

    if (!isPositiveCount(count)) return false
    return (
        isDegrees(max, maximumStatDegrees, signed) &&
        isDegrees(sum, maximumStatDegrees * count, signed) &&
        isDegrees(sumsq, maximumStatDegrees * maximumStatDegrees * count)
    )
}

function isStatGroup(value: unknown, keys: readonly string[], signedKeys: readonly string[] = []): boolean {
    return (
        isPlainObject(value) &&
        Object.entries(value).every(([key, stat]) => keys.includes(key) && isStat(stat, signedKeys.includes(key)))
    )
}

const cellGroups = ['left', 'right', 'figures', 'leaders'] as const

/** Far above the angles of a measure added up, in hundredths of a degree. */
const maximumRankValue = 10_000_000
const isRankValue = (value: unknown): boolean =>
    value === null || (Number.isSafeInteger(value) && Math.abs(value as number) <= maximumRankValue)

const isAngles = (value: unknown): boolean =>
    isEyeShape(value) && Object.values(value).every((degrees) => Math.abs(degrees) <= maximumRadialDegrees)

/** A leader's figures, its rank, and its angles, which the highest's leader carries and no other. */
function isLeader(value: unknown, carriesAngles: boolean): value is Leader {
    if (!isPlainObject(value)) return false
    const { issue, author, rank, figures, measures, ...rest } = value
    const anglesValid = carriesAngles
        ? isPlainObject(measures) && Object.keys(measures).length === 2 && isAngles(measures.left) && isAngles(measures.right)
        : measures === undefined

    return (
        Object.keys(rest).length === 0 &&
        isPositiveCount(issue) &&
        typeof author === 'string' &&
        loginPattern.test(author) &&
        Array.isArray(rank) &&
        rank.length <= 4 &&
        rank.every(isRankValue) &&
        isPlainObject(figures) &&
        Object.entries(figures).every(
            ([figure, degrees]) => figureNames.includes(figure as FigureName)
                && isDegrees(degrees, maximumStatDegrees, signedFigures.includes(figure as FigureName)),
        ) &&
        anglesValid
    )
}

/** Exactly one leader per ranking the tool has. */
function isLeaders(value: unknown, tool: Tool): boolean {
    if (!isPlainObject(value)) return false
    const rankings: readonly string[] = rankingsFor(tool)

    return (
        Object.keys(value).length === rankings.length &&
        Object.entries(value).every(([pair, leader]) => rankings.includes(pair) && isLeader(leader, pair === 'highest'))
    )
}

function isCell(value: unknown, tool: Tool): value is CellStats {
    if (!isPlainObject(value) || Object.keys(value).length !== cellGroups.length) return false
    return (
        isStatGroup(value.left, directions) &&
        isStatGroup(value.right, directions) &&
        isStatGroup(value.figures, figureNames, signedFigures) &&
        isLeaders(value.leaders, tool)
    )
}

/**
 * The compare pages compute means, spreads and maxima straight from these numbers, so every cell
 * key and every statistic is checked, not only the frame.
 */
export function parseAggregate(json: string, tool: Tool, headset: string): Aggregate | null {
    const aggregate = parseJson(json)

    if (!isPlainObject(aggregate)) return null
    const { version, count, cells } = aggregate

    if (version !== aggregateVersion || aggregate.tool !== tool || aggregate.headset !== headset) return null

    if (!isCount(count) || !isPlainObject(cells)) return null
    const cellsValid = Object.entries(cells).every(([key, cell]) => cellKeyParts(key) !== null && isCell(cell, tool))

    return cellsValid ? (aggregate as unknown as Aggregate) : null
}
