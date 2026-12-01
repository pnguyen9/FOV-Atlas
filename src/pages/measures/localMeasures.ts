/**
 * The measures the visitor added to compare only, on the "Add a measure" page. Nothing is sent
 * or stored anywhere: they live in this tab's memory, and a reload or a closed tab loses them, as
 * that page tells the visitor.
 *
 * Each takes a negative number where a published measure has its issue number, which no GitHub
 * issue has, so it joins every list, tick and colour keyed by issue. It shows only with measures
 * of its own tool and headset, and never enters any figure, mean or highest.
 */

import { shallowRef } from 'vue'
import { chooseTool, compareState, pickHeadset, slotOf, tickMeasureBeside, untickMeasure } from '../compare/compareState.ts'
import type { Submission, Tool } from '../../lib/submission.ts'
import { headsetsOf, type DataIndex, type ListedEntry } from '../../lib/submissionStore.ts'

/** Newest first, as the published measures are listed. */
const added = shallowRef<readonly ListedEntry[]>([])
let lastNumber = 0

export const isLocalIssue = (issue: number): boolean => issue < 0

/** Adds a measure and returns the number it is listed under. */
export function addLocalMeasure(submission: Submission): number {
  lastNumber -= 1
  // A local measure has no GitHub login: pages name it with `measureNamingOf`.
  added.value = [{ issue: lastNumber, entry: { author: '', submission } }, ...added.value]
  return lastNumber
}

/** Removes a measure, with its ticks on Compare. */
export function removeLocalMeasure(issue: number): void {
  const removed = added.value.find((listed) => listed.issue === issue)
  if (removed === undefined) return
  added.value = added.value.filter((listed) => listed !== removed)
  untickMeasure(removed.entry.submission.headset, issue)
}

export const hasLocalMeasures = (): boolean => added.value.length > 0

export const localEntriesOf = (tool: Tool, headset: string): ListedEntry[] =>
  added.value.filter(({ entry: { submission } }) => submission.tool === tool && submission.headset === headset)

export const localHeadsetsOf = (tool: Tool): Set<string> =>
  new Set(added.value.flatMap(({ entry: { submission } }) => (submission.tool === tool ? [submission.headset] : [])))

/** The headsets with published measures of the tool, or measures the visitor added. */
export const measuredHeadsetsOf = (dataIndex: DataIndex, tool: Tool): Set<string> =>
  new Set([...headsetsOf(dataIndex, tool).keys(), ...localHeadsetsOf(tool)])

/** How the pages name a listed measure, the visitor's own or a published one. */
export interface MeasureNaming {
  /** True for a measure added here, which the radar draws dashed and the list can remove. */
  readonly local: boolean
  /** The GitHub login, or "you". */
  readonly sender: string
  /** The GitHub issue the measure was sent in; null for a measure added here. */
  readonly issue: number | null
  /** Inside a sentence: "your measure", or "the measure quiet-owl sent in issue #12". */
  readonly phrase: string
  /** For a tick box: "your measure", or "the measure sent by quiet-owl in issue 12". */
  readonly ariaName: string
}

export function measureNamingOf({ issue, entry: { author } }: ListedEntry): MeasureNaming {
  if (isLocalIssue(issue)) return { local: true, sender: 'you', issue: null, phrase: 'your measure', ariaName: 'your measure' }
  return {
    local: false,
    sender: author,
    issue,
    phrase: `the measure ${author} sent in issue #${String(issue)}`,
    ariaName: `the measure sent by ${author} in issue ${String(issue)}`,
  }
}

/** Sets Compare to show a local measure: its tool, its headset ticked, and the measure ticked beside the highest. */
export function compareLocalMeasure(issue: number): void {
  const listed = added.value.find((candidate) => candidate.issue === issue)
  if (listed === undefined) return
  const { tool, headset } = listed.entry.submission
  chooseTool(tool)
  pickHeadset(headset)
  if (slotOf(compareState.picks, headset) !== undefined) tickMeasureBeside(headset, issue)
}

/** Forgets every local measure, as a reload does. Only tests call it, to start each case from none. */
export function clearLocalMeasures(): void {
  added.value = []
}
