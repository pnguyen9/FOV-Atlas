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
import { chooseTool, compareState, pickHeadset, setMeasures, slotOf, tickMeasureBeside } from './compareState.ts'
import type { Submission, Tool } from '../../lib/submission.ts'
import type { ListedEntry } from '../../lib/submissionStore.ts'

/** Newest first, as the published measures are listed. */
const added = shallowRef<readonly ListedEntry[]>([])
let lastNumber = 0

export const isLocalIssue = (issue: number): boolean => issue < 0

/** Adds a measure and returns the number it is listed under. */
export function addLocalMeasure(submission: Submission): number {
  lastNumber -= 1
  // A local measure has no GitHub login: pages name its sender with `senderOf`.
  added.value = [{ issue: lastNumber, entry: { author: '', submission } }, ...added.value]
  return lastNumber
}

/** Removes a measure, with its ticks on Compare. */
export function removeLocalMeasure(issue: number): void {
  const removed = added.value.find((listed) => listed.issue === issue)
  if (removed === undefined) return
  added.value = added.value.filter((listed) => listed !== removed)
  const { headset } = removed.entry.submission
  const measures = compareState.measures.get(headset)
  if (measures !== undefined) setMeasures(headset, measures.filter((pick) => pick.key !== String(issue)))
}

export const hasLocalMeasures = (): boolean => added.value.length > 0

export const localEntriesOf = (tool: Tool, headset: string): ListedEntry[] =>
  added.value.filter(({ entry: { submission } }) => submission.tool === tool && submission.headset === headset)

export const localHeadsetsOf = (tool: Tool): Set<string> =>
  new Set(added.value.flatMap(({ entry: { submission } }) => (submission.tool === tool ? [submission.headset] : [])))

/** Who sent a listed measure: the GitHub login, or "you" for a measure added here. */
export const senderOf = ({ issue, entry }: ListedEntry): string => (isLocalIssue(issue) ? 'you' : entry.author)

/** Sets Compare to show a local measure: its tool, its headset ticked, and the measure ticked beside the highest. */
export function compareLocalMeasure(issue: number): void {
  const listed = added.value.find((candidate) => candidate.issue === issue)
  if (listed === undefined) return
  const { tool, headset } = listed.entry.submission
  chooseTool(tool)
  pickHeadset(headset)
  if (slotOf(compareState.picks, headset) !== undefined) tickMeasureBeside(headset, issue)
}

/** Forgets every local measure, as a reload does. */
export function clearLocalMeasures(): void {
  added.value = []
}
