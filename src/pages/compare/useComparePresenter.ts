/**
 * Compare's logic, apart from its template: one measuring tool at a time, then the headsets measured
 * with it, as a table or on a radar. The figures come from each headset's aggregate, filtered by the
 * soft filters. Each ticked headset has a tab with its measure list, where the visitor picks the
 * measures that stand for it, its highest at first, the visitor's own compare-only measures among them.
 */

import { computed, ref, shallowRef, watch, type ComputedRef, type Ref } from 'vue'
import { leadingFigureOfRow, type CompareRow, type MeasureRow } from '../columns.ts'
import { createMeasureList, listedEntry, loadOlder, loadUntilListed, type MeasureList } from '../measures/measureList.ts'
import { useMeasurePicks } from '../measures/useMeasurePicks.ts'
import { useKeyedLoad } from '../keyedLoad.ts'
import { loadToolFigures } from '../toolFigures.ts'
import { headsetName } from '../../components/headsetName.ts'
import { aggregateSeries, measureSeries, type RadarSeries } from '../../components/radar/radarSeries.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { highestKindOf } from '../../lib/measureRanking.ts'
import { combineCells, figuresOfCombined, figuresOfMeasure, highestIssueOf, type Combined } from '../../lib/fovStats.ts'
import type { CompareView } from '../../lib/hashRoute.ts'
import type { RenderedAverage } from '../../lib/renderedAverage.ts'
import { loadedValue, type Loaded } from '../../lib/publishedFiles.ts'
import { showsRenderedAverage, toolNameOf, type Tool } from '../../lib/submission.ts'
import { headsetsOf, type Aggregate, type DataIndex, type ListedEntry } from '../../lib/storeSchema.ts'
import { slotOf, useCompareState } from '../../state/compareState.ts'
import { useDataSource } from '../../state/dataSource.ts'
import { isLocalIssue, measureNamingOf, useLocalMeasures } from '../../state/localMeasures.ts'

type DataIndexRef = Readonly<Ref<Loaded<DataIndex> | null>>

export interface ComparePresenterOptions {
  /** Null while loading. */
  readonly index: DataIndexRef
  readonly view: () => CompareView
}

export interface HeadsetChoice {
  readonly headset: string
  readonly name: string
  /** Undefined while the headset is not ticked. */
  readonly slot: number | undefined
}

export interface FilterCounts {
  readonly matching: number
  readonly total: number
  readonly toolName: string
}

export interface ComparePresenter {
  /** Whether the index lists any published measure, of any tool. */
  readonly publishedAnything: ComputedRef<boolean>
  /** With nothing published, the only things to show are the visitor's own measures. */
  readonly showsResults: ComputedRef<boolean>
  /** Whether the chosen tool's figures are loaded. */
  readonly ready: ComputedRef<boolean>
  readonly rows: ComputedRef<CompareRow[]>
  readonly measureRows: ComputedRef<MeasureRow[]>
  /** Null until a tool is chosen and its figures are loaded. */
  readonly filterCounts: ComputedRef<FilterCounts | null>
  readonly radarSeries: ComputedRef<RadarSeries[]>
  /** The headsets the radar can show, by name. */
  readonly headsetChoices: ComputedRef<HeadsetChoice[]>
  readonly pickedNames: ComputedRef<string>
  /** Whether every series colour is taken. */
  readonly full: ComputedRef<boolean>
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
  readonly shownEntries: ComputedRef<ReadonlyMap<string, ListedEntry[]>>
  readonly tickHighest: (list: MeasureList) => Promise<void>
  readonly canTickHighest: (list: MeasureList) => boolean
}

interface ChosenMeasure {
  readonly headset: string
  readonly slot: number
  readonly listed: ListedEntry
}

export function useComparePresenter({ index, view }: ComparePresenterOptions): ComparePresenter {
  const compareState = useCompareState()
  const dataSource = useDataSource()
  const messages = useMessages()
  const compareSeriesWords = messages.compare.series
  const radarSeriesWords = messages.radar.series
  const { keepHeadsets, nextMeasureSlot, pickHeadset, setMeasures, slotsFull, tickMeasureAlone, toggleMeasure } = compareState
  const { hasLocalMeasures, localEntriesOf, localHeadsetsOf, measuredHeadsetsOf } = useLocalMeasures()

  const publishedAnything = computed(
    () => index.value?.ok === true && Object.values(index.value.value.headsets).some((byHeadset) => Object.keys(byHeadset).length > 0),
  )

  /** The tool whose aggregates are loaded, which lags the chosen tool while they load. */
  const loadedTool = ref<Tool | null>(null)
  const aggregates = shallowRef<ReadonlyMap<string, Loaded<Aggregate>>>(new Map())
  /**
   * Each model's averaged rendered field of view, for the tools that follow hmdq's definition; a
   * loaded null when it has none. Left out for WIMFOV.
   */
  const averages = shallowRef<ReadonlyMap<string, Loaded<RenderedAverage | null>>>(new Map())
  const averageValue = (headset: string): RenderedAverage | null => loadedValue(averages.value.get(headset))

  /** Each headset's aggregate through the soft filters; null when its aggregate could not be loaded. */
  const combined = computed(() => {
    const byHeadset = new Map<string, Combined | null>()
    for (const [headset, loaded] of aggregates.value) {
      const aggregate = loadedValue(loaded)
      byHeadset.set(headset, aggregate === null ? null : combineCells(aggregate, compareState.filters))
    }
    return byHeadset
  })

  const ready = computed(() => compareState.tool !== null && loadedTool.value === compareState.tool)

  /** A headset kept only for the visitor's measures leaves once they are removed. */
  const shownHeadsets = computed(() => {
    const local = loadedTool.value === null ? new Set<string>() : localHeadsetsOf(loadedTool.value)
    return [...combined.value].filter(([headset]) => loadedValue(aggregates.value.get(headset))?.count !== 0 || local.has(headset))
  })

  const rows = computed<CompareRow[]>(() =>
    shownHeadsets.value.map(([headset, headsetCombined]) => ({
      key: headset,
      headset,
      name: headsetName({ headset }),
      figures: headsetCombined === null ? null : figuresOfCombined(headsetCombined),
      total: loadedValue(aggregates.value.get(headset))?.count ?? 0,
      averaged: averageValue(headset),
    })),
  )

  const filterCounts = computed(() => {
    const tool = compareState.tool
    if (tool === null || !ready.value) return null
    return {
      matching: rows.value.reduce((total, row) => total + (row.figures?.count ?? 0), 0),
      total: rows.value.reduce((total, row) => total + row.total, 0),
      toolName: toolNameOf(tool),
    }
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
    for (const { headset } of leading) pickHeadset(headset)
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
      keepHeadsets((headset) => loaded.aggregates.has(headset))
      pickHighestWhenEmpty()
    },
  })

  /** Each ticked headset's measure list; a list is replaced when its tool changes, so late answers land in a list nobody shows. */
  const lists = shallowRef(new Map<string, MeasureList>())

  const highestOf = (headset: string): number | undefined => highestIssueOf(combined.value.get(headset))

  const { shownEntries, isOpen, isShown, tickHighest, canTickHighest } = useMeasurePicks({
    lists: () => lists.value,
    highestOf,
    picks: { get: (headset) => compareState.measures.get(headset), set: setMeasures, tickAlone: tickMeasureAlone },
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
    if (chosen === undefined) tickMeasureAlone(headset, highest)
    else toggleMeasure(headset, highest)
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
          const list = createMeasureList(dataSource, tool, pick.key, headsetsOf(dataIndex, tool).get(pick.key)?.pages ?? 0, () => localEntriesOf(tool, pick.key))
          opened.set(pick.key, list)
          void openList(list)
        }
      }
      lists.value = opened
    },
    { immediate: true },
  )

  /** The ticked measures whose rows are loaded, headset by headset in the order the headsets were ticked. */
  const chosenMeasures = computed<ChosenMeasure[]>(() =>
    compareState.picks.flatMap((headsetPick) => {
      const list = lists.value.get(headsetPick.key)
      return (compareState.measures.get(headsetPick.key) ?? []).flatMap((pick) => {
        const listed = list === undefined ? undefined : listedEntry(list, Number(pick.key))
        return listed === undefined ? [] : [{ headset: headsetPick.key, slot: pick.slot, listed }]
      })
    }),
  )

  const measureRows = computed<MeasureRow[]>(() =>
    chosenMeasures.value.map(({ headset, slot, listed }) => ({
      key: String(listed.issue),
      headset,
      name: headsetName({ headset }),
      figures: figuresOfMeasure(listed.entry.submission),
      total: 1,
      averaged: averageValue(headset),
      issue: listed.issue,
      naming: measureNamingOf(listed),
      slot,
    })),
  )

  /**
   * Each ticked headset's mean, and the model's averaged outline beside its measures, in the
   * headset's colour, then each measure ticked for it, in its own colour.
   */
  const radarSeries = computed<RadarSeries[]>(() => {
    const tool = compareState.tool
    if (tool === null) return []
    const chosen = chosenMeasures.value
    return compareState.picks.flatMap((pick) => {
      const name = headsetName({ headset: pick.key })
      const own = chosen.filter((measure) => measure.headset === pick.key)
      const group: RadarSeries = {
        ...aggregateSeries({
          words: radarSeriesWords,
          key: pick.key,
          name,
          colour: pick.slot,
          combined: combined.value.get(pick.key) ?? null,
          seeText: compareSeriesWords.meanSee({ name }),
          tool,
          average: averages.value.get(pick.key) ?? null,
        }),
        outlineAlone: own.length > 0,
      }
      const highest = highestOf(pick.key)
      const kind = highestKindOf(tool)
      const measures = own.map(({ slot, listed }): RadarSeries => {
        const naming = measureNamingOf(listed)
        const isHighest = listed.issue === highest
        const yours = compareSeriesWords.yours({ name })
        const measureSee = naming.local
          ? compareSeriesWords.yoursSee({ name })
          : compareSeriesWords.measureSee({ sender: naming.sender, issue: naming.issue, name })
        return measureSeries({
          words: radarSeriesWords,
          key: String(listed.issue),
          label: naming.local ? yours : isHighest ? compareSeriesWords.highestLabel({ name, kind }) : name,
          name: naming.local ? yours : own.length > 1 ? compareSeriesWords.numbered({ name, issue: listed.issue }) : name,
          colour: slot,
          dashed: naming.local,
          seeText: isHighest ? compareSeriesWords.highestSee({ kind, name }) : measureSee,
          submission: listed.entry.submission,
          ownOutline: false,
          drawn: naming.local ? undefined : { issue: naming.issue, author: naming.sender },
        })
      })
      return [group, ...measures]
    })
  })

  const headsetChoices = computed(() =>
    rows.value
      .map((row) => ({ headset: row.headset, name: row.name, slot: slotOf(compareState.picks, row.headset) }))
      .sort((first, second) => first.name.localeCompare(second.name)),
  )
  const pickedNames = computed(() => compareState.picks.map((pick) => headsetName({ headset: pick.key })).join(messages.compare.nameSeparator))
  const full = computed(() => slotsFull())

  const showsResults = computed(() => publishedAnything.value || hasLocalMeasures())

  const chosenTab = ref<string | null>(null)
  const chooseTab = (headset: string): void => {
    chosenTab.value = headset
  }
  const openTab = computed(() => compareState.picks.find((pick) => pick.key === chosenTab.value)?.key ?? compareState.picks[0]?.key ?? null)
  const tabOptions = computed(() => compareState.picks.map((pick) => ({ value: pick.key, label: headsetName({ headset: pick.key }) })))
  const tabList = computed(() => (openTab.value === null ? undefined : lists.value.get(openTab.value)))
  const openSlots = computed(
    () => new Map((openTab.value === null ? [] : (compareState.measures.get(openTab.value) ?? [])).map((pick) => [Number(pick.key), pick.slot])),
  )
  const openFull = computed(() => openTab.value !== null && nextMeasureSlot(openTab.value) === undefined)

  function toggleTabMeasure(issue: number): void {
    if (openTab.value !== null) toggleMeasure(openTab.value, issue)
  }

  return {
    publishedAnything,
    showsResults,
    ready,
    rows,
    measureRows,
    filterCounts,
    radarSeries,
    headsetChoices,
    pickedNames,
    full,
    openTab,
    chooseTab,
    tabOptions,
    tabList,
    openSlots,
    openFull,
    toggleTabMeasure,
    shownEntries,
    tickHighest,
    canTickHighest,
  }
}
