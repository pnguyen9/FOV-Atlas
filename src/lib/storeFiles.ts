/**
 * The store's files as the submission workflow reads and writes them: storing an issue's measure
 * on its headset's pages, removing it, and keeping the index, the issue lookups, the aggregates,
 * the rendered averages and the contributor files in step. A file that fails its schema stops the
 * run with an error naming it.
 */

import { renderedAverageOf, renderedDifferences, renderedPath, type RenderedDifference } from './renderedAverage.ts'
import { readsOwnEdges, tools, type Submission, type Tool } from './submission.ts'
import { aggregatePages } from './storeAggregation.ts'
import { aggregatePath, contributorPath, entriesPerPage, indexPath, lookupNumberOf, lookupPath, pagePath } from './storeLayout.ts'
import {
    emptyContributor,
    emptyIndex,
    emptyLookup,
    emptyPage,
    headsetsOf,
    parseContributor,
    parseIndex,
    parseLookup,
    parsePage,
    type ContributorMeasures,
    type DataIndex,
    type IssueLookup,
    type Location,
    type Page,
    type StoredEntry,
} from './storeSchema.ts'
import { serialize, serializeContributor, serializeLookup, serializePage } from './storeSerialization.ts'
import { withContributorMeasure, withEntry, withLocation, withoutEntry, withRendered, withSummary } from './storeUpdates.ts'

/** The repository's data files, relative to its root. */
export interface DataFiles {
    read(path: string): string | null
    write(path: string, content: string): void
    remove(path: string): void
}

function readIndex(files: DataFiles): DataIndex {
    const json = files.read(indexPath)
    const index = json === null ? emptyIndex() : parseIndex(json)

    if (index === null) throw new Error(`${indexPath} is corrupt`)
    return index
}

function readLookup(files: DataFiles, lookupNumber: number): IssueLookup {
    const json = files.read(lookupPath(lookupNumber))
    const lookup = json === null ? emptyLookup(lookupNumber) : parseLookup(json, lookupNumber)

    if (lookup === null) throw new Error(`${lookupPath(lookupNumber)} is corrupt`)
    return lookup
}

const locationIn = (lookup: IssueLookup, issue: number): Location | null => lookup.issues[String(issue)] ?? null

/** Where the issue is stored, or null when it is not. */
export const locationOf = (files: DataFiles, issue: number): Location | null => locationIn(readLookup(files, lookupNumberOf(issue)), issue)

function writeLookup(files: DataFiles, lookup: IssueLookup): void {
    const path = lookupPath(lookup.lookup)

    if (Object.keys(lookup.issues).length === 0) files.remove(path)
    else files.write(path, serializeLookup(lookup))
}

/** Every page of a headset, as many as the index lists; a listed page that is missing is corruption. */
function readPages(files: DataFiles, index: DataIndex, tool: Tool, headset: string): Page[] {
    const pageCount = headsetsOf(index, tool).get(headset)?.pages ?? 0

    return Array.from({ length: pageCount }, (_, pageNumber) => {
        const path = pagePath(tool, headset, pageNumber)
        const json = files.read(path)
        const page = json === null ? null : parsePage(json, tool, headset, pageNumber)

        if (page === null) throw new Error(`${path} is ${json === null ? 'missing' : 'corrupt'}`)
        return page
    })
}

/** A headset's stored pages, under one tool. */
export interface StoredHeadset {
    readonly tool: Tool
    readonly headset: string
    readonly pages: readonly Page[]
}

/** Every page the index lists, headset by headset, for every tool or only the one given. */
export function storedPages(files: DataFiles, only?: Tool): StoredHeadset[] {
    const index = readIndex(files)

    return (only === undefined ? tools : [only]).flatMap((tool) =>
        [...headsetsOf(index, tool).keys()].map((headset) => ({ tool, headset, pages: readPages(files, index, tool, headset) })),)
}

export function writeAggregate(files: DataFiles, tool: Tool, headset: string, pages: readonly Page[]): void {
    files.write(aggregatePath(tool, headset), serialize(aggregatePages(tool, headset, pages)))
}

function readContributor(files: DataFiles, author: string): ContributorMeasures {
    const path = contributorPath(author)
    const json = files.read(path)
    const contributor = json === null ? emptyContributor(author) : parseContributor(json, author)

    if (contributor === null) throw new Error(`${path} is corrupt`)
    return contributor
}

export function writeContributor(files: DataFiles, contributor: ContributorMeasures): void {
    const path = contributorPath(contributor.author)

    if (Object.keys(contributor.measures).length === 0) files.remove(path)
    else files.write(path, serializeContributor(contributor))
}

/** Records where the author's issue is now stored, or drops it for null. */
function saveContributor(files: DataFiles, author: string, issue: number, location: Location | null): void {
    writeContributor(files, withContributorMeasure(readContributor(files, author), author, issue, location))
}

const entryCount = (page: Page): number => Object.keys(page.entries).length

/**
 * Writes the changed page, drops trailing pages left empty, and rebuilds the headset's aggregate
 * from all its pages. Returns the index with the headset's new summary, for the caller to write.
 */
function savePages(files: DataFiles, index: DataIndex, pages: readonly Page[], changed: Page): DataIndex {
    const { tool, headset } = changed
    const updated = pages.map((page) => (page.page === changed.page ? changed : page))

    if (changed.page === pages.length) updated.push(changed)

    for (let last = updated.at(-1); last !== undefined && entryCount(last) === 0; last = updated.at(-1)) {
        files.remove(pagePath(tool, headset, last.page))
        updated.pop()
    }

    if (changed.page < updated.length) files.write(pagePath(tool, headset, changed.page), serializePage(changed))
    const count = updated.reduce((total, page) => total + entryCount(page), 0)

    if (count === 0) files.remove(aggregatePath(tool, headset))
    else writeAggregate(files, tool, headset, updated)
    const summary = count === 0 ? null : { count, pages: updated.length }
    const updatedIndex = withSummary(index, tool, headset, summary)

    return readsOwnEdges(tool) ? saveRendered(files, updatedIndex, headset, updated) : updatedIndex
}

const submissionsOf = (pages: readonly Page[], leftOut: number | null = null): Submission[] => {
    const leftOutKey = leftOut === null ? null : String(leftOut)

    return pages.flatMap((page) =>
        Object.entries(page.entries).flatMap(([issue, { submission }]) => (issue === leftOutKey ? [] : [submission])),)
}

/**
 * Rewrites or removes a headset's averaged rendered field of view, which only the measures that
 * read their headset's edges feed; returns the index listing it.
 */
function saveRendered(files: DataFiles, index: DataIndex, headset: string, pages: readonly Page[]): DataIndex {
    const average = renderedAverageOf(headset, submissionsOf(pages))

    if (average === null) {
        files.remove(renderedPath(headset))
        return withRendered(index, headset, null)
    }
    files.write(renderedPath(headset), serialize(average))
    return withRendered(index, headset, average.count)
}

/** The page the lookup names for the issue, and the issue's entry on it. */
function pageHolding(pages: readonly Page[], location: Location, issue: number): { readonly page: Page; readonly entry: StoredEntry } {
    const page = pages[location.page]
    const entry = page?.entries[String(issue)]

    if (page === undefined || entry === undefined) {
        throw new Error(`${lookupPath(lookupNumberOf(issue))} points issue ${String(issue)} to a page without it`)
    }
    return { page, entry }
}

interface Removal {
    /** For the caller to write. */
    readonly index: DataIndex
    /** The login stored with the removed entry. */
    readonly author: string
    readonly created: string | undefined
}

/** Takes the issue's entry off its page. */
function removeEntry(files: DataFiles, index: DataIndex, location: Location, issue: number): Removal {
    const pages = readPages(files, index, location.tool, location.headset)
    const { page, entry } = pageHolding(pages, location, issue)

    return { index: savePages(files, index, pages, withoutEntry(page, issue)), author: entry.author, created: entry.created }
}

/** Takes the issue off the store; false when it is not stored. */
export function removeIssue(files: DataFiles, issue: number): boolean {
    const lookup = readLookup(files, lookupNumberOf(issue))
    const location = locationIn(lookup, issue)

    if (location === null) return false
    const removal = removeEntry(files, readIndex(files), location, issue)

    files.write(indexPath, serialize(removal.index))
    writeLookup(files, withLocation(lookup, issue, null))
    saveContributor(files, removal.author, issue, null)
    return true
}

/**
 * Replaces the entry in place when the issue stays on its headset; otherwise moves it to the last
 * page of its new one. An entry already stored keeps its creation date. The index and the issue's
 * lookup are read once and written once. Returns how the measure's rendered field of view differs
 * from the average of the model's other measures.
 */
export function store(files: DataFiles, issue: number, author: string, created: string | null, submission: Submission): RenderedDifference[] {
    const { tool, headset } = submission
    const lookup = readLookup(files, lookupNumberOf(issue))
    const location = locationIn(lookup, issue)
    const staysOnHeadset = location?.tool === tool && location.headset === headset
    const removal = location !== null && !staysOnHeadset ? removeEntry(files, readIndex(files), location, issue) : null
    const index = removal?.index ?? readIndex(files)
    const pages = readPages(files, index, tool, headset)
    const differences = readsOwnEdges(tool)
        ? renderedDifferences(submission, renderedAverageOf(headset, submissionsOf(pages, issue)))
        : []
    const holding = staysOnHeadset ? pageHolding(pages, location, issue) : null
    /** The issue's entry as stored before, wherever it was. */
    const previous = holding?.entry ?? removal
    const last = pages[pages.length - 1]
    const hasRoom = last !== undefined && entryCount(last) < entriesPerPage
    const target = holding?.page ?? (hasRoom ? last : emptyPage(tool, headset, pages.length))
    const kept = previous?.created ?? created
    const saved = savePages(files, index, pages, withEntry(target, issue, { author, ...(kept === null ? {} : { created: kept }), submission }))

    files.write(indexPath, serialize(saved))
    const stored = { tool, headset, page: target.page }

    writeLookup(files, withLocation(lookup, issue, stored))

    // An author who renamed their GitHub account since the first version is listed under the new login only.
    if (previous !== null && previous.author.toLowerCase() !== author.toLowerCase()) {
        saveContributor(files, previous.author, issue, null)
    }
    saveContributor(files, author, issue, stored)
    return differences
}
