/**
 * Changes to the store's files, each returning a new value and leaving the given one as it was:
 * entries on a page, issue locations in a lookup or a contributor file, and headset summaries and
 * rendered averages in the index. Lookups, contributor files and the index keep their records in
 * order, by issue number or headset id, whatever order the changes come in.
 */

import {
    headsetsOf,
    type ContributorMeasures,
    type DataIndex,
    type HeadsetSummary,
    type IssueLookup,
    type Location,
    type Page,
    type StoredEntry,
} from './storeSchema.ts'
import type { Tool } from './submission.ts'

export function withEntry(page: Page, issue: number, entry: StoredEntry): Page {
    return { ...page, entries: Object.fromEntries([...Object.entries(page.entries), [String(issue), entry]]) }
}

export function withoutEntry(page: Page, issue: number): Page {
    return { ...page, entries: Object.fromEntries(Object.entries(page.entries).filter(([key]) => key !== String(issue))) }
}

/** Orders a record's entries by key, as `localeCompare` orders them. */
export function byKey([first]: readonly [string, unknown], [second]: readonly [string, unknown]): number {
    return first.localeCompare(second)
}

/** The record with one key set or, for null, dropped; ordered by `order` when given. */
function withKey<Value>(
    record: Readonly<Record<string, Value>>,
    key: string,
    value: Value | null,
    order?: (first: readonly [string, Value], second: readonly [string, Value]) => number,
): Record<string, Value> {
    const entries = new Map(Object.entries(record))

    if (value === null) entries.delete(key)
    else entries.set(key, value)
    return Object.fromEntries(order === undefined ? entries : [...entries].sort(order))
}

/** Issue locations with one set or, for null, dropped; ordered by issue number. */
function withIssueLocation(
    issues: Readonly<Record<string, Location>>,
    issue: number,
    location: Location | null,
): Record<string, Location> {
    return withKey(issues, String(issue), location, ([first], [second]) => Number(first) - Number(second))
}

export function withLocation(lookup: IssueLookup, issue: number, location: Location | null): IssueLookup {
    return { ...lookup, issues: withIssueLocation(lookup.issues, issue, location) }
}

/** The person's measures with one issue moved, added or, for null, dropped, under the author's current spelling. */
export function withContributorMeasure(
    contributor: ContributorMeasures,
    author: string,
    issue: number,
    location: Location | null,
): ContributorMeasures {
    return { ...contributor, author, measures: withIssueLocation(contributor.measures, issue, location) }
}

export function withSummary(index: DataIndex, tool: Tool, headset: string, summary: HeadsetSummary | null): DataIndex {
    const summaries = withKey(Object.fromEntries(headsetsOf(index, tool)), headset, summary, byKey)
    const headsets = withKey(index.headsets, tool, Object.keys(summaries).length > 0 ? summaries : null)

    return { ...index, headsets }
}

/** Lists a headset's averaged rendered field of view with the measures it pools, or drops it for null. */
export function withRendered(index: DataIndex, headset: string, measures: number | null): DataIndex {
    const rendered = withKey(index.rendered ?? {}, headset, measures, byKey)
    const { headsets, version } = index

    if (Object.keys(rendered).length === 0) return { version, headsets }
    return { version, headsets, rendered }
}
