/**
 * Compare's logic, apart from its template: one measuring tool at a time, then the headsets measured
 * with it, as a table or on a radar. The figures come from each headset's aggregate, filtered by the
 * soft filters. Each ticked headset has a tab with its measure list, where the visitor picks the
 * measures that stand for it, its highest at first, the visitor's own compare-only measures among them.
 */

import { computed, ref, shallowRef, watch, type ComputedRef, type Ref, type ShallowRef } from 'vue'
import { leadingFigureOfRow, type CompareRow, type MeasureRow } from './columns.ts'
import { createMeasureList, listedEntry, loadOlder, loadUntilListed, type MeasureList } from '../measures/measureList.ts'
import { useMeasurePicks } from '../measures/useMeasurePicks.ts'
import { headsetName } from '../../components/measureLabels.ts'
import { aggregateSeries, highestMeasureWords, measureSeries, type RadarSeries } from '../../components/radar/radarSeries.ts'
import { combineCells, figuresOfCombined, figuresOfMeasure, highestIssueOf, type Combined } from '../../lib/fovStats.ts'
import type { CompareView } from '../../lib/hashRoute.ts'
import type { RenderedAverage } from '../../lib/renderedAverage.ts'
import { loadedValue, loadFigures, loadRenderedAverage, type Loaded } from '../../lib/siteData.ts'
import { showsRenderedAverage, toolNameOf, type Tool } from '../../lib/submission.ts'
import { headsetsOf, type Aggregate, type DataIndex, type ListedEntry } from '../../lib/submissionStore.ts'
import { slotOf, useCompareState } from '../../state/compareState.ts'
import { isLocalIssue, measureNamingOf, useLocalMeasures } from '../../state/localMeasures.ts'

type DataIndexRef = Readonly<Ref<Loaded<DataIndex> | null>>

export interface ToolFiguresOptions {
  /** Null while loading. */
  readonly index: DataIndexRef
  /** The tool whose figures are wanted; null loads nothing. */
  readonly tool: () => Tool | null
  /** The headsets to load the figures of. */
  readonly headsetsOf: (dataIndex: DataIndex, tool: Tool) => readonly string[]
  /** Called once a tool's figures are in place, with the headsets loaded. */
  readonly onLoaded: (headsets: readonly string[]) => void
}

export interface ToolFigures {
  /** The tool whose aggregates are loaded, which lags the chosen tool while they load. */
  readonly loadedTool: Readonly<Ref<Tool | null>>
  readonly aggregates: Readonly<ShallowRef<ReadonlyMap<string, Loaded<Aggregate>>>>
  /**
   * Each model's averaged rendered field of view, for the tools that follow hmdq's definition; a
   * loaded null when it has none. Left out for WIMFOV.
   */
  readonly averages: Readonly<ShallowRef<ReadonlyMap<string, Loaded<RenderedAverage | null>>>>
  /** Each headset's aggregate through the soft filters; null when its aggregate could not be loaded. */
  readonly combined: ComputedRef<ReadonlyMap<string, Combined | null>>
}

/** Loads one tool's aggregates and rendered averages, dropping the answers for a tool left while they load. */
export function useToolFigures({ index, tool, headsetsOf: headsetsToLoad, onLoaded }: ToolFiguresOptions): ToolFigures {
  const compareState = useCompareState()
  const loadedTool = ref<Tool | null>(null)
  const aggregates = shallowRef<ReadonlyMap<string, Loaded<Aggregate>>>(new Map())
  const averages = shallowRef<ReadonlyMap<string, Loaded<RenderedAverage | null>>>(new Map())

  async function loadTool(wanted: Tool, dataIndex: DataIndex): Promise<void> {
    const headsets = headsetsToLoad(dataIndex, wanted)
    const averaged = showsRenderedAverage(wanted) ? headsets : []
    const [loaded, loadedAverages] = await Promise.all([
      Promise.all(headsets.map(async (headset) => [headset, await loadFigures(dataIndex, wanted, headset)] as const)),
      Promise.all(averaged.map(async (headset) => [headset, await loadRenderedAverage(dataIndex, headset)] as const)),
    ])
    if (tool() !== wanted) return
    aggregates.value = new Map(loaded)
    averages.value = new Map(loadedAverages)
    loadedTool.value = wanted
    onLoaded(headsets)
  }

  watch(
    [tool, index],
    async ([wanted, loadedIndex]) => {
      if (wanted !== null && loadedIndex?.ok === true && wanted !== loadedTool.value) await loadTool(wanted, loadedIndex.value)
    },
    { immediate: true },
  )

  const combined = computed(() => {
    const byHeadset = new Map<string, Combined | null>()
    for (const [headset, loaded] of aggregates.value) {
      const aggregate = loadedValue(loaded)
      byHeadset.set(headset, aggregate === null ? null : combineCells(aggregate, compareState.filters))
    }
    return byHeadset
  })

  return { loadedTool, aggregates, averages, combined }
}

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
  const { keepHeadsets, nextMeasureSlot, pickHeadset, setMeasures, slotsFull, tickMeasureAlone, toggleMeasure } = compareState
  const { hasLocalMeasures, localEntriesOf, localHeadsetsOf, measuredHeadsetsOf } = useLocalMeasures()

  const publishedAnything = computed(
    () => index.value?.ok === true && Object.values(index.value.value.headsets).some((byHeadset) => Object.keys(byHeadset).length > 0),
  )

  /** A headset with only the visitor's own measures of the tool has no figures, but still a row. */
  const { loadedTool, aggregates, averages, combined } = useToolFigures({
    index,
    tool: () => compareState.tool,
    headsetsOf: (dataIndex, tool) => [...measuredHeadsetsOf(headsetsOf(dataIndex, tool).keys(), tool)],
    onLoaded: (headsets) => {
      keepHeadsets((headset) => headsets.includes(headset))
      pickHighestWhenEmpty()
    },
  })
  const averageValue = (headset: string): RenderedAverage | null => loadedValue(averages.value.get(headset))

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
   * figure each was chosen by (see `leadingFigureOf`), so it never starts blank. While another tool's figures load,
   * the rows still belong to the previous tool, so it waits.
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
          const list = createMeasureList(tool, pick.key, headsetsOf(dataIndex, tool).get(pick.key)?.pages ?? 0, () => localEntriesOf(tool, pick.key))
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
          key: pick.key,
          name,
          colour: pick.slot,
          combined: combined.value.get(pick.key) ?? null,
          seeText: `the mean on the ${name}`,
          tool,
          average: averages.value.get(pick.key) ?? null,
        }),
        outlineAlone: own.length > 0,
      }
      const highest = highestOf(pick.key)
      const measures = own.map(({ slot, listed }): RadarSeries => {
        const { local, sender, issue, phrase } = measureNamingOf(listed)
        const isHighest = issue === highest
        return measureSeries({
          key: String(listed.issue),
          label: local ? `${name} · ${sender}` : isHighest ? `${name} · ${highestMeasureWords(tool)}` : name,
          name: local ? `${name} · ${sender}` : own.length > 1 ? `${name} #${String(listed.issue)}` : name,
          colour: slot,
          dashed: local,
          seeText: `${isHighest ? `the ${highestMeasureWords(tool)}` : phrase} on the ${name}`,
          submission: listed.entry.submission,
          ownOutline: false,
          drawn: issue === null ? undefined : { issue, author: sender },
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
  const pickedNames = computed(() => compareState.picks.map((pick) => headsetName({ headset: pick.key })).join(', '))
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
