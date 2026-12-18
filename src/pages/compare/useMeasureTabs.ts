/**
 * Compare's measure tabs: one per ticked headset, showing its measure list, where the visitor ticks
 * the measures that stand for it.
 */

import { computed, ref, type ComputedRef } from 'vue'
import { loadOlder, type MeasureList } from '../measures/measureList.ts'
import { slotsByIssue } from '../measures/useMeasurePicks.ts'
import { headsetName } from '../../lib/headsets.ts'
import { useCompareState } from '../../state/compareState.ts'

export interface MeasureTabsOptions {
    /** Each ticked headset's measure list. */
    readonly lists: () => ReadonlyMap<string, MeasureList>
}

export interface MeasureTabs {
    /** The headset whose measure list is shown; the first ticked one until another tab is chosen. */
    readonly openTab: ComputedRef<string | null>
    readonly chooseTab: (headset: string) => void
    readonly tabOptions: ComputedRef<{ value: string; label: string }[]>
    readonly tabList: ComputedRef<MeasureList | undefined>
    /** The open tab's ticked measures, by issue, with their series colours. */
    readonly openSlots: ComputedRef<ReadonlyMap<number, number>>
    /** Whether the open tab's headset has no measure colour left. */
    readonly openFull: ComputedRef<boolean>
    readonly toggleTabMeasure: (issue: number) => void
    /** Loads the open tab's next older page of measures, if it has one. */
    readonly loadOlderTab: () => Promise<void>
}

export function useMeasureTabs({ lists }: MeasureTabsOptions): MeasureTabs {
    const compareState = useCompareState()

    const chosenTab = ref<string | null>(null)
    const chooseTab = (headset: string): void => {
        chosenTab.value = headset
    }
    const openTab = computed(() => compareState.picks.find((pick) => pick.key === chosenTab.value)?.key ?? compareState.picks[0]?.key ?? null)
    const tabOptions = computed(() => compareState.picks.map((pick) => ({ value: pick.key, label: headsetName({ headset: pick.key }) })))
    const tabList = computed(() => (openTab.value === null ? undefined : lists().get(openTab.value)))
    const openSlots = computed(() => slotsByIssue(openTab.value === null ? [] : (compareState.measures.get(openTab.value) ?? [])))
    const openFull = computed(() => openTab.value !== null && compareState.nextMeasureSlot(openTab.value) === undefined)

    function toggleTabMeasure(issue: number): void {
        if (openTab.value !== null) compareState.toggleMeasure(openTab.value, issue)
    }

    const loadOlderTab = (): Promise<void> => (tabList.value === undefined ? Promise.resolve() : loadOlder(tabList.value))

    return { openTab, chooseTab, tabOptions, tabList, openSlots, openFull, toggleTabMeasure, loadOlderTab }
}
