/**
 * The headset page's logic, apart from its template: one tool at a time among those the model was
 * measured with, its figures through the soft filters, the model's averaged rendered field of view,
 * and the measure list, whose ticked measures the radar draws beside everyone's mean. On opening,
 * the measure a link names is ticked alone, or else the highest.
 */

import { computed, ref, shallowRef, watch, type ComputedRef, type Ref } from 'vue'
import { everyoneColour, headsetRadarSeries } from './headsetRadarSeries.ts'
import { formatCell, headlineColumnsFor, type CompareRow } from '../columns.ts'
import { useKeyedLoad } from '../keyedLoad.ts'
import { listedEntry, loadOlder, openMeasureList, type MeasureList } from '../measures/measureList.ts'
import { slotsByIssue, useMeasurePicks } from '../measures/useMeasurePicks.ts'
import { shapeFigureLines, type ShapeFigureLine } from '../radar/shapeFigures.ts'
import { compareRowOf, filterCountsOf, filteredAggregate } from '../toolFigures.ts'
import type { RadarSeries } from '../../components/radar/radarSeries.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { highestIssueOf, type Combined, type FilterCounts } from '../../lib/fovStats.ts'
import type { LinkedMeasure } from '../../lib/hashRoute.ts'
import { loadedValue, type Loaded } from '../../lib/publishedFiles.ts'
import type { RenderedAverage } from '../../lib/renderedAverage.ts'
import { headsetsOf, type Aggregate, type DataIndex, type ListedEntry } from '../../lib/storeSchema.ts'
import { showsRenderedAverage, toolNameOf, tools, type Tool } from '../../lib/submission.ts'
import { seriesSlotCount, togglePick, useCompareState, type SeriesPick } from '../../state/compareState.ts'
import { useDataSource } from '../../state/dataSource.ts'
import { useLocalMeasures } from '../../state/localMeasures.ts'

export interface HeadsetPresenterOptions {
    /** Null while loading. */
    readonly index: Readonly<Ref<Loaded<DataIndex> | null>>
    readonly headset: () => string
    /** The measure the page's link names, if any. */
    readonly measure: () => LinkedMeasure | null
}

export interface Headline {
    readonly id: string
    readonly label: string
    readonly title: string
    readonly value: string
}

export interface HeadsetPresenter {
    /** Null while the index loads, or when the model has no measure with any tool. */
    readonly tool: ComputedRef<Tool | null>
    readonly toolOptions: ComputedRef<{ value: Tool; label: string }[]>
    readonly chooseTool: (tool: Tool) => void
    /** Whether the page shows the model's averaged rendered field of view. */
    readonly showsAverage: ComputedRef<boolean>
    /** Null while loading or when not shown; a loaded null when the model has none. */
    readonly average: Readonly<Ref<Loaded<RenderedAverage | null> | null>>
    /** The tool's aggregate for the model; null while it loads. */
    readonly aggregate: Readonly<Ref<Loaded<Aggregate> | null>>
    /** The aggregate through the soft filters; null while it loads or when it couldn't be loaded. */
    readonly combined: ComputedRef<Combined | null>
    /** All of the model's measures with the tool, filters aside. */
    readonly totalCount: ComputedRef<number>
    readonly headlines: ComputedRef<Headline[]>
    /** Null while the tool's figures load, or when they couldn't be loaded. */
    readonly filterCounts: ComputedRef<FilterCounts | null>
    /** Null while the tool's first page of measures loads. */
    readonly list: Readonly<Ref<MeasureList | null>>
    /** The listed measures the filters let through. */
    readonly shownEntries: ComputedRef<ListedEntry[]>
    /** The ticked measures, by issue, with their series colours. */
    readonly slots: ComputedRef<ReadonlyMap<number, number>>
    /** Whether every measure colour is taken. */
    readonly full: ComputedRef<boolean>
    readonly togglePicked: (issue: number) => void
    readonly tickHighest: (list: MeasureList) => Promise<void>
    readonly canTickHighest: (list: MeasureList) => boolean
    readonly radarSeries: ComputedRef<RadarSeries[]>
    /** Each drawn shape's own width, height and diagonal, shown above the radar. */
    readonly shapeFigures: ComputedRef<ShapeFigureLine[]>
    readonly emptyRadarText: ComputedRef<string>
}

/** Ticked measures take the colours after everyone's mean. */
const firstMeasureSlot = everyoneColour + 1

export function useHeadsetPresenter({ index, headset, measure }: HeadsetPresenterOptions): HeadsetPresenter {
    const dataSource = useDataSource()
    const compareState = useCompareState()
    const messages = useMessages()
    const words = messages.headsetPage
    const { localEntriesOf, measuredHeadsetsOf } = useLocalMeasures()

    const availableTools = computed(() => {
        const dataIndex = loadedValue(index.value)

        return dataIndex === null ? [] : tools.filter((candidate) => measuredHeadsetsOf(headsetsOf(dataIndex, candidate).keys(), candidate).has(headset()))
    })
    /** The tool picked on this page, or by the link; it wins over the one picked on Compare. */
    const chosenTool = ref<Tool | null>(measure()?.tool ?? null)

    watch(measure, (linked) => {
        if (linked !== null) chosenTool.value = linked.tool
    })
    const tool = computed<Tool | null>(() => {
        const available = availableTools.value

        if (chosenTool.value !== null && available.includes(chosenTool.value)) return chosenTool.value

        if (compareState.tool !== null && available.includes(compareState.tool)) return compareState.tool
        return available[0] ?? null
    })
    const toolOptions = computed(() => availableTools.value.map((available) => ({ value: available, label: toolNameOf(available) })))
    const chooseTool = (picked: Tool): void => {
        chosenTool.value = picked
    }

    /** Shown for the tools that show it, and while the model has no measure at all. */
    const showsAverage = computed(() => tool.value === null || showsRenderedAverage(tool.value))
    const average = shallowRef<Loaded<RenderedAverage | null> | null>(null)

    useKeyedLoad({
        key: () => {
            const dataIndex = loadedValue(index.value)

            return dataIndex === null || !showsAverage.value ? null : { dataIndex, headset: headset() }
        },
        onWanted: () => {
            average.value = null
        },
        load: ({ dataIndex, headset: wanted }) => dataSource.loadRenderedAverage(dataIndex, wanted),
        onLoaded: (loaded) => {
            average.value = loaded
        },
    })

    const aggregate = shallowRef<Loaded<Aggregate> | null>(null)
    /** Replaced for each headset and tool, so answers to requests made for another one land in a list nobody shows. */
    const list = shallowRef<MeasureList | null>(null)
    const picks = ref<SeriesPick[]>([])
    const combined = computed(() => filteredAggregate(aggregate.value, compareState.filters))

    const picking = useMeasurePicks({
        lists: () => new Map<string, MeasureList>(list.value === null ? [] : [[list.value.headset, list.value]]),
        highestOf: () => highestIssueOf(combined.value),
        picks: {
            get: () => picks.value,
            set: (_headset, kept) => {
                picks.value = kept
            },
            tickAlone: (_headset, issue) => {
                picks.value = [{ key: String(issue), slot: firstMeasureSlot }]
            },
        },
    })

    useKeyedLoad({
        key: () => {
            const dataIndex = loadedValue(index.value)
            const currentTool = tool.value

            return currentTool === null || dataIndex === null ? null : { dataIndex, tool: currentTool, headset: headset(), measure: measure() }
        },
        onWanted: () => {
            aggregate.value = null
            list.value = null
            picks.value = []
        },
        load: async ({ dataIndex, tool: currentTool, headset: wanted }) => {
            const opened = openMeasureList({ dataSource, dataIndex, tool: currentTool, headset: wanted, localEntriesOf })
            const [loadedAggregate] = await Promise.all([dataSource.loadFigures(dataIndex, currentTool, wanted), loadOlder(opened)])

            return { opened, loadedAggregate }
        },
        onLoaded: async ({ opened, loadedAggregate }, { tool: currentTool, measure: linked }) => {
            list.value = opened
            aggregate.value = loadedAggregate

            if (linked?.tool !== currentTool || !(await picking.tickAlone(opened, linked.issue))) await picking.tickHighest(opened)
        },
    })

    const totalCount = computed(() => loadedValue(aggregate.value)?.count ?? 0)

    /** The model's figures as a Compare row, for the headlines and the filter counts; null without figures. */
    const headlineRow = computed<CompareRow | null>(() => {
        const currentTool = tool.value

        if (currentTool === null || combined.value === null) return null
        return compareRowOf({
            tool: currentTool,
            headset: headset(),
            name: '',
            aggregate: aggregate.value,
            combined: combined.value,
            averaged: loadedValue(average.value),
        })
    })

    const headlines = computed(() => {
        const row = headlineRow.value

        if (tool.value === null || row === null) return []
        return headlineColumnsFor(tool.value, messages.compare).map((column) => ({
            id: column.id,
            label: column.label,
            title: column.title,
            value: formatCell(column, row),
        }))
    })

    const filterCounts = computed(() => (tool.value === null || headlineRow.value === null ? null : filterCountsOf(tool.value, [headlineRow.value])))

    const shownEntries = computed(() => (list.value === null ? [] : (picking.shownEntries.value.get(list.value.headset) ?? [])))
    const slots = computed(() => slotsByIssue(picks.value))
    const full = computed(() => picks.value.length > seriesSlotCount - firstMeasureSlot)

    function togglePicked(issue: number): void {
        picks.value = togglePick(picks.value, String(issue), firstMeasureSlot)
    }

    const radarSeries = computed<RadarSeries[]>(() => {
        const currentTool = tool.value

        if (currentTool === null) return []
        return headsetRadarSeries({
            tool: currentTool,
            combined: combined.value,
            average: average.value,
            picks: picks.value,
            listedOf: (issue) => (list.value === null ? undefined : listedEntry(list.value, issue)),
            filterGazes: compareState.filters.gaze,
            words: { headset: messages.headsetPage.series, radar: messages.radar.series },
        })
    })

    const shapeFigures = computed(() =>
        shapeFigureLines({
            tool: tool.value,
            series: radarSeries.value,
            showMean: compareState.radar.showMean,
            labels: messages.radar.shapeFigures.labels,
        }))

    const emptyRadarText = computed(() => (combined.value?.count === 0 ? words.radarNoMatch : words.radarEmpty))

    return {
        tool,
        toolOptions,
        chooseTool,
        showsAverage,
        average,
        aggregate,
        combined,
        totalCount,
        headlines,
        filterCounts,
        list,
        shownEntries,
        slots,
        full,
        togglePicked,
        tickHighest: picking.tickHighest,
        canTickHighest: picking.canTickHighest,
        radarSeries,
        shapeFigures,
        emptyRadarText,
    }
}
