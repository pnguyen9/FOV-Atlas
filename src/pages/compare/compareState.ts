/**
 * What the visitor chose on Compare and on the headset pages: the tool, the filters, the
 * headsets ticked and the radar settings. It lives for the visit, so going to a
 * headset page and back finds everything as it was left. Pages read it through `compareState`
 * each time, since a reset replaces its nested objects.
 */

import { reactive } from 'vue'
import type { EyeChoice, FilterChoices } from '../../lib/fovStats.ts'
import type { SceneName } from '../../lib/scene.ts'
import { tools, type Tool } from '../../lib/submission.ts'
import { defaultColumnsFor, type CompareColumnId } from './columns.ts'
import { unsorted, type ListSort } from '../../lib/listSort.ts'

/** Colours a chart can tell apart; a further series would have to repeat one. */
export const seriesSlotCount = 8

/** A ticked series and the colour slot it keeps until unticked, whatever else is ticked. */
export interface SeriesPick {
  readonly key: string
  readonly slot: number
}

/** The lowest slot from `firstSlot` that none of `taken` holds. */
export function freeSlot(taken: readonly SeriesPick[], firstSlot = 1): number | undefined {
  const held = new Set(taken.map((pick) => pick.slot))
  return Array.from({ length: seriesSlotCount - firstSlot + 1 }, (_, offset) => firstSlot + offset).find((candidate) => !held.has(candidate))
}

/** Ticks `key` into the lowest free slot from `firstSlot`; unchanged when every slot is taken. */
export function withPick(picks: readonly SeriesPick[], key: string, firstSlot = 1): SeriesPick[] {
  const slot = freeSlot(picks, firstSlot)
  return slot === undefined ? [...picks] : [...picks, { key, slot }]
}

export function togglePick(picks: readonly SeriesPick[], key: string, firstSlot = 1): SeriesPick[] {
  return picks.some((pick) => pick.key === key) ? picks.filter((pick) => pick.key !== key) : withPick(picks, key, firstSlot)
}

export const slotOf = (picks: readonly SeriesPick[], key: string): number | undefined => picks.find((pick) => pick.key === key)?.slot

interface CompareState {
  tool: Tool | null
  /** Headsets ticked on Compare. */
  picks: SeriesPick[]
  /**
   * The measures standing for each ticked headset, by issue, in the radar and the table. A headset
   * missing here, or with only the visitor's own measures (see `localMeasures.ts`), gets its highest
   * too once its list loads; an empty list is the visitor's choice.
   */
  measures: Map<string, SeriesPick[]>
  filters: FilterChoices
  /** Each tool has its own columns. */
  columns: Record<Tool, CompareColumnId[]>
  /**
   * Null, or a column the tool lacks, sorts by the first shown column: by default the figure the
   * tool ranks its highest measure by.
   */
  sort: ListSort<CompareColumnId>
  /** The order of the measure lists, on the headset pages and in Compare's tabs alike. */
  measureSort: ListSort
  radar: {
    eye: EyeChoice
    /** When on, each group's mean shape is drawn too, dash-dotted. */
    showMean: boolean
    showRendered: boolean
    view: 'shape' | 'see'
    scene: SceneName
    /** The series whose shape is the window in "what you see". */
    through: string | null
    enlarged: boolean
  }
}

function initialState(): CompareState {
  return {
    tool: null,
    picks: [],
    measures: new Map(),
    filters: { eyeDepth: [], noseBridge: [], tuning: [], gaze: [] },
    columns: Object.fromEntries(tools.map((tool) => [tool, defaultColumnsFor(tool)])) as Record<Tool, CompareColumnId[]>,
    sort: { column: null, descending: true },
    measureSort: unsorted,
    radar: { eye: 'union', showMean: false, showRendered: true, view: 'shape', scene: 'room', through: null, enlarged: false },
  }
}

export const compareState = reactive<CompareState>(initialState())

export function resetCompareState(): void {
  Object.assign(compareState, initialState())
}

/** Sets the measures standing for `headset`. */
export function setMeasures(headset: string, measures: SeriesPick[]): void {
  compareState.measures = new Map([...compareState.measures, [headset, measures]])
}

/** Picks a tool, dropping the measures ticked for another one. */
export function chooseTool(tool: Tool): void {
  if (compareState.tool !== tool) compareState.measures = new Map()
  compareState.tool = tool
}

/** Every colour Compare uses: one per ticked headset, which its first measure takes, and one per further measure. */
const takenSlots = (): SeriesPick[] => [...compareState.picks, ...[...compareState.measures.values()].flat()]

/** True when no colour is left for another headset or measure. */
export const slotsFull = (): boolean => freeSlot(takenSlots()) === undefined

export function pickHeadset(headset: string): void {
  const slot = freeSlot(takenSlots())
  if (slot !== undefined && slotOf(compareState.picks, headset) === undefined) compareState.picks = [...compareState.picks, { key: headset, slot }]
}

export function toggleHeadset(headset: string): void {
  if (slotOf(compareState.picks, headset) === undefined) pickHeadset(headset)
  else keepHeadsets((kept) => kept !== headset)
}

/** Unticks the headsets `keeps` refuses, with their measures. */
export function keepHeadsets(keeps: (headset: string) => boolean): void {
  compareState.picks = compareState.picks.filter((pick) => keeps(pick.key))
  compareState.measures = new Map([...compareState.measures].filter(([headset]) => keeps(headset)))
}

/** The colour a further measure of `headset` gets: the headset's own while none of its measures holds it. */
export function nextMeasureSlot(headset: string): number | undefined {
  const own = slotOf(compareState.picks, headset)
  const measures = compareState.measures.get(headset) ?? []
  return own !== undefined && !measures.some((pick) => pick.slot === own) ? own : freeSlot(takenSlots())
}

/** Unticks one measure of `headset`; a headset nothing was chosen for stays so. */
export function untickMeasure(headset: string, issue: number): void {
  const measures = compareState.measures.get(headset)
  if (measures !== undefined) setMeasures(headset, measures.filter((pick) => pick.key !== String(issue)))
}

export function toggleMeasure(headset: string, issue: number): void {
  const measures = compareState.measures.get(headset) ?? []
  const key = String(issue)
  if (measures.some((pick) => pick.key === key)) {
    untickMeasure(headset, issue)
    return
  }
  const slot = nextMeasureSlot(headset)
  if (slot !== undefined) setMeasures(headset, [...measures, { key, slot }])
}

/** Ticks one measure alone for a ticked headset, in the headset's colour. */
export function tickMeasureAlone(headset: string, issue: number): void {
  const slot = slotOf(compareState.picks, headset)
  if (slot !== undefined) setMeasures(headset, [{ key: String(issue), slot }])
}

/**
 * Ticks one more measure for a ticked headset. Before its list has loaded, the measure takes a
 * colour of its own, leaving the headset's colour to the highest the list ticks once loaded.
 */
export function tickMeasureBeside(headset: string, issue: number): void {
  const measures = compareState.measures.get(headset)
  const key = String(issue)
  if (measures?.some((pick) => pick.key === key) === true) return
  const slot = measures === undefined ? freeSlot(takenSlots()) : nextMeasureSlot(headset)
  if (slot !== undefined) setMeasures(headset, [...(measures ?? []), { key, slot }])
}
