/**
 * Compare's logic, apart from its template: one measuring tool at a time, then the headsets measured
 * with it, as a table or on a radar. The figures come from each headset's aggregate, filtered by the
 * soft filters. Each ticked headset has a tab with its measure list, where the visitor picks the
 * measures that stand for it, its highest at first, the visitor's own compare-only measures among them.
 */

import { computed, type ComputedRef } from 'vue'
import { compareRadarSeries } from './compareRadarSeries.ts'
import { shapeFigureLines, type ShapeFigureLine } from '../radar/shapeFigures.ts'
import { useCompareFigures, type CompareFigures, type CompareFiguresOptions } from './useCompareFigures.ts'
import { useMeasureTabs, type MeasureTabs } from './useMeasureTabs.ts'
import { useTickedMeasureLists, type TickedMeasureLists } from './useTickedMeasureLists.ts'
import { headsetName } from '../../components/headsetName.ts'
import type { RadarSeries } from '../../components/radar/radarSeries.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { slotOf, useCompareState } from '../../state/compareState.ts'
import { useLocalMeasures } from '../../state/localMeasures.ts'

export type ComparePresenterOptions = CompareFiguresOptions

export interface HeadsetChoice {
    readonly headset: string
    readonly name: string
    /** Undefined while the headset is not ticked. */
    readonly slot: number | undefined
}

export interface ComparePresenter
    extends MeasureTabs,
    Pick<CompareFigures, 'ready' | 'rows' | 'filterCounts'>,
    Pick<TickedMeasureLists, 'measureRows' | 'shownEntries' | 'tickHighest' | 'canTickHighest'> {
    /** Whether the index lists any published measure, of any tool. */
    readonly publishedAnything: ComputedRef<boolean>
    /** With nothing published, the only things to show are the visitor's own measures. */
    readonly showsResults: ComputedRef<boolean>
    readonly radarSeries: ComputedRef<RadarSeries[]>
    /** Each shape the radar draws, with its own size; none while nothing is drawn. */
    readonly shapeFigures: ComputedRef<ShapeFigureLine[]>
    /** The headsets the radar can show, by name. */
    readonly headsetChoices: ComputedRef<HeadsetChoice[]>
    readonly pickedNames: ComputedRef<string>
    /** Whether every series colour is taken. */
    readonly full: ComputedRef<boolean>
}

export function useComparePresenter({ index, view }: ComparePresenterOptions): ComparePresenter {
    const compareState = useCompareState()
    const messages = useMessages()
    const { hasLocalMeasures } = useLocalMeasures()
    const figures = useCompareFigures({ index, view })
    const ticked = useTickedMeasureLists({ index, figures })
    const tabs = useMeasureTabs({ lists: () => ticked.lists.value })

    const publishedAnything = computed(
        () => index.value?.ok === true && Object.values(index.value.value.headsets).some((byHeadset) => Object.keys(byHeadset).length > 0),
    )
    const showsResults = computed(() => publishedAnything.value || hasLocalMeasures())

    const radarSeries = computed<RadarSeries[]>(() => {
        const tool = compareState.tool

        return tool === null
            ? []
            : compareRadarSeries({
                tool,
                picks: compareState.picks,
                chosen: ticked.chosenMeasures.value,
                combined: figures.combined.value,
                averages: figures.averages.value,
                highestOf: figures.highestOf,
                filterGazes: compareState.filters.gaze,
                words: { compare: messages.compare.series, radar: messages.radar.series },
            })
    })

    const shapeFigures = computed(() =>
        shapeFigureLines({
            tool: compareState.tool,
            series: radarSeries.value,
            showMean: compareState.radar.showMean,
            labels: messages.radar.shapeFigures.labels,
        }))

    const headsetChoices = computed(() =>
        figures.rows.value
            .map((row) => ({ headset: row.headset, name: row.name, slot: slotOf(compareState.picks, row.headset) }))
            .sort((first, second) => first.name.localeCompare(second.name)),)
    const pickedNames = computed(() => compareState.picks.map((pick) => headsetName({ headset: pick.key })).join(messages.compare.nameSeparator))
    const full = computed(() => compareState.slotsFull())

    return {
        ...tabs,
        publishedAnything,
        showsResults,
        ready: figures.ready,
        rows: figures.rows,
        filterCounts: figures.filterCounts,
        measureRows: ticked.measureRows,
        shownEntries: ticked.shownEntries,
        tickHighest: ticked.tickHighest,
        canTickHighest: ticked.canTickHighest,
        radarSeries,
        shapeFigures,
        headsetChoices,
        pickedNames,
        full,
    }
}
