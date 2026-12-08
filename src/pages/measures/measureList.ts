/**
 * The published measures of one headset with one tool, loaded a page at a time, newest first: the
 * list a headset page shows, and each tab of the headsets ticked on Compare. The visitor's own
 * measures of that tool and headset (see `localMeasures.ts`) are listed first.
 */

import { shallowReactive } from 'vue'
import { submissionMatches, type FilterChoices } from '../../lib/fovStats.ts'
import type { DataSource } from '../../lib/siteData.ts'
import type { Tool } from '../../lib/submission.ts'
import { headsetsOf, listedEntriesOf, type DataIndex, type ListedEntry } from '../../lib/storeSchema.ts'
import { isLocalIssue, type LocalMeasures } from '../../state/localMeasures.ts'

export interface MeasureList {
  readonly dataSource: DataSource
  readonly tool: Tool
  readonly headset: string
  /** The visitor's own measures of the tool and headset, newest first. */
  readonly localEntries: () => readonly ListedEntry[]
  /** The published measures loaded so far, newest first. */
  published: readonly ListedEntry[]
  /** The next older page to load, or -1 once every page is loaded. */
  nextPage: number
  failed: boolean
  /** The page load under way, which a second request joins. */
  pending: Promise<void> | null
}

/** A list with nothing loaded yet; `pages` is how many the index says the headset has. */
export const createMeasureList = (
  dataSource: DataSource,
  tool: Tool,
  headset: string,
  pages: number,
  localEntries: () => readonly ListedEntry[],
): MeasureList => shallowReactive({ dataSource, tool, headset, localEntries, published: [], nextPage: pages - 1, failed: false, pending: null })

export interface MeasureListRequest {
  readonly dataSource: DataSource
  readonly dataIndex: DataIndex
  readonly tool: Tool
  readonly headset: string
  readonly localEntriesOf: LocalMeasures['localEntriesOf']
}

/** A list with nothing loaded yet, of as many pages as the index gives the headset with the tool. */
export const openMeasureList = ({ dataSource, dataIndex, tool, headset, localEntriesOf }: MeasureListRequest): MeasureList =>
  createMeasureList(dataSource, tool, headset, headsetsOf(dataIndex, tool).get(headset)?.pages ?? 0, () => localEntriesOf(tool, headset))

export const isLoading = (list: MeasureList): boolean => list.pending !== null

async function loadNext(list: MeasureList): Promise<void> {
  const loaded = await list.dataSource.loadPage(list.tool, list.headset, list.nextPage)
  list.pending = null
  if (!loaded.ok) {
    list.failed = true
    return
  }
  list.failed = false
  list.published = [...list.published, ...listedEntriesOf(loaded.value)].sort((first, second) => second.issue - first.issue)
  list.nextPage -= 1
}

/** Loads the next older page, once at a time. */
export function loadOlder(list: MeasureList): Promise<void> {
  if (list.nextPage < 0) return Promise.resolve()
  list.pending ??= loadNext(list)
  return list.pending
}

/** Every measure the list shows, filters aside: the visitor's own, then the published ones loaded so far. */
export const listedEntries = (list: MeasureList): ListedEntry[] => [...list.localEntries(), ...list.published]

export const listedEntry = (list: MeasureList, issue: number): ListedEntry | undefined =>
  listedEntries(list).find((listed) => listed.issue === issue)

/** Loads older pages until every one of the published `issues` is listed, or no page is left or one fails. */
export async function loadUntilListed(list: MeasureList, issues: readonly number[]): Promise<void> {
  const unlisted = (): boolean => issues.some((issue) => !isLocalIssue(issue) && listedEntry(list, issue) === undefined)
  while (unlisted() && list.nextPage >= 0 && !list.failed) await loadOlder(list)
}

export const matchingEntries = (list: MeasureList, filters: FilterChoices): ListedEntry[] =>
  listedEntries(list).filter(({ entry }) => submissionMatches(entry.submission, filters))
