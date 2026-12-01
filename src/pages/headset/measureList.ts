/**
 * The published measures of one headset with one tool, loaded a page at a time, newest first: the
 * list a headset page shows, and each tab of the headsets ticked on Compare.
 */

import { shallowReactive } from 'vue'
import { submissionMatches, type FilterChoices } from '../../lib/fovStats.ts'
import { loadPage } from '../../lib/siteData.ts'
import type { Tool } from '../../lib/submission.ts'
import { listedEntriesOf, type ListedEntry } from '../../lib/submissionStore.ts'

export interface MeasureList {
  readonly tool: Tool
  readonly headset: string
  entries: readonly ListedEntry[]
  /** The next older page to load, or -1 once every page is loaded. */
  nextPage: number
  failed: boolean
  loading: boolean
  /** The page load under way, which a second request joins. */
  pending: Promise<void> | null
}

/** A list with nothing loaded yet; `pages` is how many the index says the headset has. */
export const createMeasureList = (tool: Tool, headset: string, pages: number): MeasureList =>
  shallowReactive({ tool, headset, entries: [], nextPage: pages - 1, failed: false, loading: false, pending: null })

async function loadNext(list: MeasureList): Promise<void> {
  list.loading = true
  const loaded = await loadPage(list.tool, list.headset, list.nextPage)
  list.loading = false
  list.pending = null
  if (!loaded.ok) {
    list.failed = true
    return
  }
  list.failed = false
  list.entries = [...list.entries, ...listedEntriesOf(loaded.value)].sort((first, second) => second.issue - first.issue)
  list.nextPage -= 1
}

/** Loads the next older page, once at a time. */
export function loadOlder(list: MeasureList): Promise<void> {
  if (list.nextPage < 0) return Promise.resolve()
  list.pending ??= loadNext(list)
  return list.pending
}

export const listedEntry = (list: MeasureList, issue: number): ListedEntry | undefined =>
  list.entries.find((listed) => listed.issue === issue)

/** Loads older pages until every one of `issues` is listed, or no page is left or one fails. */
export async function loadUntilListed(list: MeasureList, issues: readonly number[]): Promise<void> {
  const unlisted = (): boolean => issues.some((issue) => listedEntry(list, issue) === undefined)
  while (unlisted() && list.nextPage >= 0 && !list.failed) await loadOlder(list)
}

export const matchingEntries = (list: MeasureList, filters: FilterChoices): ListedEntry[] =>
  list.entries.filter(({ entry }) => submissionMatches(entry.submission, filters))
