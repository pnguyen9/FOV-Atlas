/**
 * The measure list of each headset ticked on Compare, opened for the loaded tool, and the measures
 * the visitor picks from them to stand for their headsets, the highest at first.
 */

import { computed, shallowRef, watch, type ComputedRef, type Ref } from 'vue'
import type { CompareFigures } from './useCompareFigures.ts'
import type { MeasureRow } from '../columns.ts'
import { listedEntry, loadOlder, loadUntilListed, openMeasureList, type MeasureList } from '../measures/measureList.ts'
import { useMeasurePicks, type MeasurePicksControls } from '../measures/useMeasurePicks.ts'
import { headsetName } from '../../components/headsetName.ts'
import { figuresOfMeasure } from '../../lib/fovStats.ts'
import { loadedValue, type Loaded } from '../../lib/publishedFiles.ts'
import type { DataIndex, ListedEntry } from '../../lib/storeSchema.ts'
import { useCompareState } from '../../state/compareState.ts'
import { useDataSource } from '../../state/dataSource.ts'
import { isLocalIssue, measureNamingOf, useLocalMeasures } from '../../state/localMeasures.ts'

export interface TickedMeasureListsOptions {
    /** Null while loading. */
    readonly index: Readonly<Ref<Loaded<DataIndex> | null>>
    readonly figures: Pick<CompareFigures, 'loadedTool' | 'ready' | 'highestOf' | 'averageOf'>
}

/** A measure ticked for a headset, with its series colour and its loaded row. */
export interface ChosenMeasure {
    readonly headset: string
    readonly slot: number
    readonly listed: ListedEntry
}

export interface TickedMeasureLists extends Pick<MeasurePicksControls, 'shownEntries' | 'tickHighest' | 'canTickHighest'> {
    /** Each ticked headset's measure list, for the loaded tool. */
    readonly lists: Readonly<Ref<ReadonlyMap<string, MeasureList>>>
    /** The ticked measures whose rows are loaded, headset by headset in the order the headsets were ticked. */
    readonly chosenMeasures: ComputedRef<ChosenMeasure[]>
    readonly measureRows: ComputedRef<MeasureRow[]>
}

export function useTickedMeasureLists({ index, figures }: TickedMeasureListsOptions): TickedMeasureLists {
    const compareState = useCompareState()
    const dataSource = useDataSource()
    const { localEntriesOf } = useLocalMeasures()
    const { loadedTool, ready, highestOf, averageOf } = figures

    /** A list is replaced when its tool changes, so late answers land in a list nobody shows. */
    const lists = shallowRef<ReadonlyMap<string, MeasureList>>(new Map())

    const { shownEntries, isOpen, isShown, tickHighest, canTickHighest } = useMeasurePicks({
        lists: () => lists.value,
        highestOf,
        picks: { get: (headset) => compareState.measures.get(headset), set: compareState.setMeasures, tickAlone: compareState.tickMeasureAlone },
    })

    /** Loads a new list far enough to show its ticked measures, then ticks the highest of a headset nothing was chosen for. */
    async function openList(list: MeasureList): Promise<void> {
        const { headset } = list

        await loadOlder(list)
        const chosen = compareState.measures.get(headset)
        const onlyLocal = chosen !== undefined && chosen.length > 0 && chosen.every((pick) => isLocalIssue(Number(pick.key)))
        const highest = chosen === undefined || onlyLocal ? highestOf(headset) : undefined
        const wanted = (chosen ?? []).map((pick) => Number(pick.key))

        await loadUntilListed(list, highest === undefined ? wanted : [...wanted, highest])

        if (!isOpen(list) || compareState.measures.get(headset) !== chosen) return

        if (highest === undefined || !isShown(list, highest)) return

        if (chosen === undefined) compareState.tickMeasureAlone(headset, highest)
        else compareState.toggleMeasure(headset, highest)
    }

    watch(
        [() => compareState.picks, ready],
        () => {
            const tool = loadedTool.value
            const dataIndex = loadedValue(index.value)
            const opened = new Map<string, MeasureList>()

            if (ready.value && tool !== null && dataIndex !== null) {
                for (const pick of compareState.picks) {
                    const existing = lists.value.get(pick.key)

                    if (existing?.tool === tool) {
                        opened.set(pick.key, existing)
                        continue
                    }
                    const list = openMeasureList({ dataSource, dataIndex, tool, headset: pick.key, localEntriesOf })

                    opened.set(pick.key, list)
                    void openList(list)
                }
            }
            lists.value = opened
        },
        { immediate: true },
    )

    const chosenMeasures = computed<ChosenMeasure[]>(() =>
        compareState.picks.flatMap((headsetPick) => {
            const list = lists.value.get(headsetPick.key)

            return (compareState.measures.get(headsetPick.key) ?? []).flatMap((pick) => {
                const listed = list === undefined ? undefined : listedEntry(list, Number(pick.key))

                return listed === undefined ? [] : [{ headset: headsetPick.key, slot: pick.slot, listed }]
            })
        }),)

    const measureRows = computed<MeasureRow[]>(() =>
        chosenMeasures.value.map(({ headset, slot, listed }) => ({
            key: String(listed.issue),
            headset,
            name: headsetName({ headset }),
            figures: figuresOfMeasure(listed.entry.submission),
            total: 1,
            averaged: averageOf(headset),
            issue: listed.issue,
            naming: measureNamingOf(listed),
            slot,
        })),)

    return { lists, chosenMeasures, measureRows, shownEntries, tickHighest, canTickHighest }
}
