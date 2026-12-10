/**
 * The measures ticked in the open measure lists, on a headset page and in Compare's tabs: ticking
 * one alone once its row is loaded and shown, the highest among them, and dropping the ticks the
 * filters hide. Each page keeps the ticks where it needs them, through `MeasurePicks`.
 */

import { computed, watch, type ComputedRef } from 'vue'
import type { ListedEntry } from '../../lib/storeSchema.ts'
import { useCompareState, type SeriesPick } from '../../state/compareState.ts'
import { isLocalIssue } from '../../state/localMeasures.ts'
import { isLoading, listedEntry, loadUntilListed, matchingEntries, type MeasureList } from './measureList.ts'

/** Where a page keeps the ticks of each headset's list. */
export interface MeasurePicks {
    /** Undefined while nothing was chosen for the headset. */
    readonly get: (headset: string) => readonly SeriesPick[] | undefined
    readonly set: (headset: string, picks: SeriesPick[]) => void
    readonly tickAlone: (headset: string, issue: number) => void
}

/** The series colour of each ticked measure, by issue, for its list's swatches and tick boxes. */
export const slotsByIssue = (picks: readonly SeriesPick[]): ReadonlyMap<number, number> => new Map(picks.map((pick) => [Number(pick.key), pick.slot]))

export interface MeasurePicksOptions {
    /** The open lists by headset; a list missing here was replaced, and its late answers are dropped. */
    readonly lists: () => ReadonlyMap<string, MeasureList>
    /** The issue of the headset's highest measure among those the filters let through. */
    readonly highestOf: (headset: string) => number | undefined
    readonly picks: MeasurePicks
}

export interface MeasurePicksControls {
    /** Per headset, the listed measures the filters let through. */
    readonly shownEntries: ComputedRef<ReadonlyMap<string, ListedEntry[]>>
    readonly isOpen: (list: MeasureList) => boolean
    readonly isShown: (list: MeasureList, issue: number) => boolean
    /** Ticks one measure alone, loading older pages until its row is listed; false when it never is, or the filters hide it. */
    readonly tickAlone: (list: MeasureList, issue: number) => Promise<boolean>
    readonly tickHighest: (list: MeasureList) => Promise<void>
    readonly canTickHighest: (list: MeasureList) => boolean
}

export function useMeasurePicks({ lists, highestOf, picks }: MeasurePicksOptions): MeasurePicksControls {
    const compareState = useCompareState()
    const shownEntries = computed(() => new Map([...lists()].map(([headset, list]) => [headset, matchingEntries(list, compareState.filters)])))

    const isOpen = (list: MeasureList): boolean => lists().get(list.headset) === list
    const isShown = (list: MeasureList, issue: number): boolean =>
        shownEntries.value.get(list.headset)?.some((listed) => listed.issue === issue) === true

    async function tickAlone(list: MeasureList, issue: number): Promise<boolean> {
        await loadUntilListed(list, [issue])

        if (!isOpen(list) || !isShown(list, issue)) return false
        picks.tickAlone(list.headset, issue)
        return true
    }

    async function tickHighest(list: MeasureList): Promise<void> {
        const issue = highestOf(list.headset)

        if (issue !== undefined) await tickAlone(list, issue)
    }

    const canTickHighest = (list: MeasureList): boolean => highestOf(list.headset) !== undefined && !isLoading(list)

    // A ticked measure the filters hide has no row left to untick it, so it is unticked. A published
    // one on a page not loaded yet keeps its tick until that page loads.
    watch(shownEntries, (shown) => {
        for (const [headset, entries] of shown) {
            const list = lists().get(headset)
            const chosen = picks.get(headset)

            if (list === undefined || chosen === undefined) continue
            const kept = chosen.filter((pick) => {
                const issue = Number(pick.key)

                return entries.some((listed) => listed.issue === issue) || (!isLocalIssue(issue) && listedEntry(list, issue) === undefined)
            })

            if (kept.length < chosen.length) picks.set(headset, kept)
        }
    })

    return { shownEntries, isOpen, isShown, tickAlone, tickHighest, canTickHighest }
}
