/**
 * Changes to the store's files, each returning a new value and leaving the given one as it was:
 * entries on a page, issue locations in a lookup or a contributor file, and headset summaries and
 * rendered averages in the index. Lookups, contributor files and the index keep their records in
 * order, by issue number or headset id, whatever order the changes come in.
 */

import type { ContributorMeasures, DataIndex, HeadsetSummary, IssueLookup, Location, Page, StoredEntry } from './storeSchema.ts'
import type { Tool } from './submission.ts'

export function withEntry(page: Page, issue: number, entry: StoredEntry): Page {
  return { ...page, entries: Object.fromEntries([...Object.entries(page.entries), [String(issue), entry]]) }
}

export function withoutEntry(page: Page, issue: number): Page {
  return { ...page, entries: Object.fromEntries(Object.entries(page.entries).filter(([key]) => key !== String(issue))) }
}

/** Issue locations with one set or, for null, dropped; ordered by issue number. */
function withIssueLocation(
  issues: Readonly<Record<string, Location>>,
  issue: number,
  location: Location | null,
): Record<string, Location> {
  const kept = Object.entries(issues).filter(([key]) => key !== String(issue))
  if (location !== null) kept.push([String(issue), location])
  return Object.fromEntries(kept.sort(([first], [second]) => Number(first) - Number(second)))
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
  const byTool = new Map(Object.entries(index.headsets))
  const summaries = new Map(Object.entries(byTool.get(tool) ?? {}))
  if (summary === null) summaries.delete(headset)
  else summaries.set(headset, summary)
  if (summaries.size > 0) byTool.set(tool, Object.fromEntries([...summaries].sort(([first], [second]) => first.localeCompare(second))))
  else byTool.delete(tool)
  return { ...index, headsets: Object.fromEntries(byTool) }
}

/** Lists a headset's averaged rendered field of view with the measures it pools, or drops it for null. */
export function withRendered(index: DataIndex, headset: string, measures: number | null): DataIndex {
  const rendered = new Map(Object.entries(index.rendered ?? {}))
  if (measures === null) rendered.delete(headset)
  else rendered.set(headset, measures)
  const { headsets, version } = index
  if (rendered.size === 0) return { version, headsets }
  return { version, headsets, rendered: Object.fromEntries([...rendered].sort(([first], [second]) => first.localeCompare(second))) }
}
