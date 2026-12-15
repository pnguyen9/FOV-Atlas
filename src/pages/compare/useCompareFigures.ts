/**
 * Compare's figures for the chosen tool: each headset's aggregate and averaged rendered field of
 * view, loaded together, then filtered by the soft filters into one row per headset.
 */

import { computed, ref, shallowRef, watch, type ComputedRef, type Ref } from 'vue'
import { leadingFigureOfRow, type CompareRow } from '../columns.ts'
import { useKeyedLoad } from '../keyedLoad.ts'
import { compareRowOf, filterCountsOf, filteredAggregate, loadToolFigures } from '../toolFigures.ts'
import { headsetName } from '../../components/headsetName.ts'
import { highestIssueOf, type Combined, type FilterCounts } from '../../lib/fovStats.ts'
import type { CompareView } from '../../lib/hashRoute.ts'
import type { RenderedAverage } from '../../lib/renderedAverage.ts'
import { loadedValue, type Loaded } from '../../lib/publishedFiles.ts'
import { showsRenderedAverage, type Tool } from '../../lib/submission.ts'
import { headsetsOf, type Aggregate, type DataIndex } from '../../lib/storeSchema.ts'
import { useCompareState } from '../../state/compareState.ts'
import { useDataSource } from '../../state/dataSource.ts'
import { useLocalMeasures } from '../../state/localMeasures.ts'

export interface CompareFiguresOptions {
    /** Null while loading. */
    readonly index: Readonly<Ref<Loaded<DataIndex> | null>>
    readonly view: () => CompareView
}

export interface CompareFigures {
    /** The tool whose figures are loaded, which lags the chosen tool while they load. */
    readonly loadedTool: Readonly<Ref<Tool | null>>
    /** Whether the chosen tool's figures are loaded. */
    readonly ready: ComputedRef<boolean>
    /** Each headset's aggregate through the soft filters; null when its aggregate could not be loaded. */
    readonly combined: ComputedRef<ReadonlyMap<string, Combined | null>>
    /**
   * Each model's averaged rendered field of view, for the tools that follow hmdq's definition; a
   * loaded null when it has none. Left out for WIMFOV.
   */
    readonly averages: Readonly<Ref<ReadonlyMap<string, Loaded<RenderedAverage | null>>>>
    readonly averageOf: (headset: string) => RenderedAverage | null
    /** The issue of the headset's highest measure among those passing the filters. */
    readonly highestOf: (headset: string) => number | undefined
    readonly rows: ComputedRef<CompareRow[]>
    /** Null until a tool is chosen and its figures are loaded. */
    readonly filterCounts: ComputedRef<FilterCounts | null>
}

export function useCompareFigures({ index, view }: CompareFiguresOptions): CompareFigures {
    const compareState = useCompareState()
    const dataSource = useDataSource()
    const { localHeadsetsOf, measuredHeadsetsOf } = useLocalMeasures()

    const loadedTool = ref<Tool | null>(null)
    const aggregates = shallowRef<ReadonlyMap<string, Loaded<Aggregate>>>(new Map())
    const averages = shallowRef<ReadonlyMap<string, Loaded<RenderedAverage | null>>>(new Map())
    const averageOf = (headset: string): RenderedAverage | null => loadedValue(averages.value.get(headset))

    const combined = computed(() => {
        const byHeadset = new Map<string, Combined | null>()

        for (const [headset, loaded] of aggregates.value) byHeadset.set(headset, filteredAggregate(loaded, compareState.filters))
        return byHeadset
    })
    const highestOf = (headset: string): number | undefined => highestIssueOf(combined.value.get(headset))

    const ready = computed(() => compareState.tool !== null && loadedTool.value === compareState.tool)

    /** A headset kept only for the visitor's measures leaves once they are removed. */
    const shownHeadsets = computed(() => {
        const local = loadedTool.value === null ? new Set<string>() : localHeadsetsOf(loadedTool.value)

        return [...combined.value].filter(([headset]) => loadedValue(aggregates.value.get(headset))?.count !== 0 || local.has(headset))
    })

    const rows = computed<CompareRow[]>(() => {
        const tool = loadedTool.value

        return tool === null
            ? []
            : shownHeadsets.value.map(([headset, headsetCombined]) =>
                compareRowOf({
                    tool,
                    headset,
                    name: headsetName({ headset }),
                    aggregate: aggregates.value.get(headset),
                    combined: headsetCombined,
                    averaged: averageOf(headset),
                }),)
    })

    const filterCounts = computed(() => {
        const tool = compareState.tool

        return tool === null || !ready.value ? null : filterCountsOf(tool, rows.value)
    })

    /**
   * Opening the radar with nothing ticked shows the two headsets whose highest measures lead, by the
   * figure each was chosen by (see `leadingFigureOfRow`), so it never starts blank. While another tool's
   * figures load, the rows still belong to the previous tool, so it waits.
   */
    function pickHighestWhenEmpty(): void {
        const tool = compareState.tool

        if (view() !== 'radar' || !ready.value || compareState.picks.length > 0 || tool === null) return
        const leading = rows.value
            .flatMap((row) => {
                const value = leadingFigureOfRow(tool, row)

                return value === undefined || row.figures?.count === 0 ? [] : [{ headset: row.headset, value }]
            })
            .sort((first, second) => second.value - first.value)
            .slice(0, 2)

        for (const { headset } of leading) compareState.pickHeadset(headset)
    }

    watch(view, pickHighestWhenEmpty)

    useKeyedLoad({
        key: () => {
            const dataIndex = loadedValue(index.value)
            const tool = compareState.tool

            return dataIndex === null || tool === null ? null : { dataIndex, tool }
        },
        /** A headset with only the visitor's own measures of the tool has no figures, but still a row. */
        load: ({ dataIndex, tool }) =>
            loadToolFigures(dataSource, {
                dataIndex,
                tool,
                headsets: [...measuredHeadsetsOf(headsetsOf(dataIndex, tool).keys(), tool)],
                averages: showsRenderedAverage(tool),
            }),
        onLoaded: (loaded, { tool }) => {
            aggregates.value = loaded.aggregates
            averages.value = loaded.averages
            loadedTool.value = tool
            compareState.keepHeadsets((headset) => loaded.aggregates.has(headset))
            pickHighestWhenEmpty()
        },
    })

    return { loadedTool, ready, combined, averages, averageOf, highestOf, rows, filterCounts }
}
