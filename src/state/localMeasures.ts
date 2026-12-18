/**
 * The measures the visitor added to compare only, on the "Add a measure" page. Nothing is sent
 * or stored anywhere: they live in this tab's memory, and a reload or a closed tab loses them, as
 * that page tells the visitor.
 *
 * Each takes a negative number where a published measure has its issue number, which no GitHub
 * issue has, so it joins every list, tick and colour keyed by issue. It shows only with measures
 * of its own tool and headset, and never enters any figure, mean or highest.
 */

import { provide, shallowRef, type InjectionKey } from 'vue'
import { injectProvided } from './provided.ts'
import { slotOf, type CompareState } from './compareState.ts'
import type { Submission, Tool } from '../lib/submission.ts'
import type { ListedEntry } from '../lib/storeSchema.ts'

export const isLocalIssue = (issue: number): boolean => issue < 0

/**
 * Who a listed measure is from, which the pages word: the visitor, for a measure added here, which
 * the radar draws dashed and the list can remove, or the GitHub login that sent it with the GitHub
 * issue it was sent in.
 */
export type MeasureNaming =
    | { readonly local: true }
    | { readonly local: false; readonly sender: string; readonly issue: number }

export const measureNamingOf = ({ issue, entry: { author } }: ListedEntry): MeasureNaming =>
    isLocalIssue(issue) ? { local: true } : { local: false, sender: author, issue }

export interface LocalMeasures {
    /** Adds a measure and returns the number it is listed under. */
    readonly addLocalMeasure: (submission: Submission) => number
    /** Removes a measure, with its ticks on Compare. */
    readonly removeLocalMeasure: (issue: number) => void
    readonly hasLocalMeasures: () => boolean
    readonly localEntriesOf: (tool: Tool, headset: string) => ListedEntry[]
    readonly localHeadsetsOf: (tool: Tool) => Set<string>
    /** The headsets with published measures of the tool (`published`, from `headsetsOf`), or measures the visitor added. */
    readonly measuredHeadsetsOf: (published: Iterable<string>, tool: Tool) => Set<string>
    /** Sets Compare to show a local measure: its tool, its headset ticked, and the measure ticked beside the highest. */
    readonly compareLocalMeasure: (issue: number) => void
}

/** The visitor's measures for one visit, ticked and unticked in `compareState`. */
export function createLocalMeasures(compareState: CompareState): LocalMeasures {
    /** Newest first, as the published measures are listed. */
    const added = shallowRef<readonly ListedEntry[]>([])
    let lastNumber = 0

    function addLocalMeasure(submission: Submission): number {
        lastNumber -= 1
        // A local measure has no GitHub login: pages name it with `measureNamingOf`.
        added.value = [{ issue: lastNumber, entry: { author: '', submission } }, ...added.value]
        return lastNumber
    }

    function removeLocalMeasure(issue: number): void {
        const removed = added.value.find((listed) => listed.issue === issue)

        if (removed === undefined) return
        added.value = added.value.filter((listed) => listed !== removed)
        compareState.untickMeasure(removed.entry.submission.headset, issue)
    }

    const hasLocalMeasures = (): boolean => added.value.length > 0

    const localEntriesOf = (tool: Tool, headset: string): ListedEntry[] =>
        added.value.filter(({ entry: { submission } }) => submission.tool === tool && submission.headset === headset)

    const localHeadsetsOf = (tool: Tool): Set<string> =>
        new Set(added.value.flatMap(({ entry: { submission } }) => (submission.tool === tool ? [submission.headset] : [])))

    const measuredHeadsetsOf = (published: Iterable<string>, tool: Tool): Set<string> => new Set([...published, ...localHeadsetsOf(tool)])

    function compareLocalMeasure(issue: number): void {
        const listed = added.value.find((candidate) => candidate.issue === issue)

        if (listed === undefined) return
        const { tool, headset } = listed.entry.submission

        compareState.chooseTool(tool)
        compareState.pickHeadset(headset)

        if (slotOf(compareState.picks, headset) !== undefined) compareState.tickMeasureBeside(headset, issue)
    }

    return { addLocalMeasure, removeLocalMeasure, hasLocalMeasures, localEntriesOf, localHeadsetsOf, measuredHeadsetsOf, compareLocalMeasure }
}

export const localMeasuresKey: InjectionKey<LocalMeasures> = Symbol('local measures')

/** Shares `measures` with every component below the caller's. */
export function provideLocalMeasures(measures: LocalMeasures): void {
    provide(localMeasuresKey, measures)
}

export function useLocalMeasures(): LocalMeasures {
    return injectProvided(localMeasuresKey, 'local measures')
}
