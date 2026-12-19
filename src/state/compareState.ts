/**
 * What the visitor chose on Compare and on the headset pages: the tool, the filters, the
 * headsets ticked and the radar settings. The app root creates one for the visit and provides it,
 * so going to a headset page and back finds everything as it was left. Components read it through
 * the state object each time, since its operations replace nested objects such as `picks`.
 */

import { provide, reactive, type InjectionKey } from 'vue'
import { injectProvided } from './provided.ts'
import { noFilters, type EyeChoice, type FilterChoices } from '../lib/fovStats.ts'
import type { SceneName } from '../lib/scene.ts'
import { tools, type Tool } from '../lib/submission.ts'
import { defaultColumnsFor, type CompareColumnId } from '../lib/compareColumnIds.ts'
import { unsorted, type ListSort } from '../lib/listSort.ts'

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
function withPick(picks: readonly SeriesPick[], key: string, firstSlot = 1): SeriesPick[] {
    const slot = freeSlot(picks, firstSlot)

    return slot === undefined ? [...picks] : [...picks, { key, slot }]
}

export function togglePick(picks: readonly SeriesPick[], key: string, firstSlot = 1): SeriesPick[] {
    return picks.some((pick) => pick.key === key) ? picks.filter((pick) => pick.key !== key) : withPick(picks, key, firstSlot)
}

export const slotOf = (picks: readonly SeriesPick[], key: string): number | undefined => picks.find((pick) => pick.key === key)?.slot

export interface CompareChoices {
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
        /** When on, each group's model average rendered field of view is outlined, in short dashes. */
        showRenderedAverage: boolean
        /** When on, each measure's own headset's rendered field of view is outlined, dotted. */
        showRenderedOwn: boolean
        view: 'shape' | 'see'
        scene: SceneName
        /** The series whose shape is the window in "what you see". */
        through: string | null
        enlarged: boolean
    }
}

export interface CompareActions {
    /** Sets the measures standing for `headset`. */
    readonly setMeasures: (headset: string, measures: SeriesPick[]) => void
    /** Picks a tool, dropping the measures ticked for another one. */
    readonly chooseTool: (tool: Tool) => void
    /** True when no colour is left for another headset or measure. */
    readonly slotsFull: () => boolean
    readonly pickHeadset: (headset: string) => void
    readonly toggleHeadset: (headset: string) => void
    /** Unticks the headsets `keeps` refuses, with their measures. */
    readonly keepHeadsets: (keeps: (headset: string) => boolean) => void
    /** The colour a further measure of `headset` gets: the headset's own while none of its measures holds it. */
    readonly nextMeasureSlot: (headset: string) => number | undefined
    /** Unticks one measure of `headset`; a headset nothing was chosen for stays so. */
    readonly untickMeasure: (headset: string, issue: number) => void
    readonly toggleMeasure: (headset: string, issue: number) => void
    /** Ticks one measure alone for a ticked headset, in the headset's colour. */
    readonly tickMeasureAlone: (headset: string, issue: number) => void
    /**
     * Ticks one more measure for a ticked headset. Before its list has loaded, the measure takes a
     * colour of its own, leaving the headset's colour to the highest the list ticks once loaded.
     */
    readonly tickMeasureBeside: (headset: string, issue: number) => void
}

/** The reactive choices with the operations that change them together. */
export type CompareState = CompareChoices & CompareActions

function initialChoices(): CompareChoices {
    return {
        tool: null,
        picks: [],
        measures: new Map(),
        filters: noFilters(),
        columns: Object.fromEntries(tools.map((tool) => [tool, defaultColumnsFor(tool)])) as Record<Tool, CompareColumnId[]>,
        sort: { column: null, descending: true },
        measureSort: unsorted,
        radar: {
            eye: 'union',
            showMean: false,
            showRenderedAverage: false,
            showRenderedOwn: true,
            view: 'shape',
            scene: 'room',
            through: null,
            enlarged: false,
        },
    }
}

export function createCompareState(): CompareState {
    const choices = reactive<CompareChoices>(initialChoices())

    function setMeasures(headset: string, measures: SeriesPick[]): void {
        choices.measures = new Map([...choices.measures, [headset, measures]])
    }

    function chooseTool(tool: Tool): void {
        if (choices.tool !== tool) choices.measures = new Map()
        choices.tool = tool
    }

    /** Every colour Compare uses: one per ticked headset, which its first measure takes, and one per further measure. */
    const takenSlots = (): SeriesPick[] => [...choices.picks, ...[...choices.measures.values()].flat()]

    const slotsFull = (): boolean => freeSlot(takenSlots()) === undefined

    function pickHeadset(headset: string): void {
        const slot = freeSlot(takenSlots())

        if (slot !== undefined && slotOf(choices.picks, headset) === undefined) choices.picks = [...choices.picks, { key: headset, slot }]
    }

    function toggleHeadset(headset: string): void {
        if (slotOf(choices.picks, headset) === undefined) pickHeadset(headset)
        else keepHeadsets((kept) => kept !== headset)
    }

    function keepHeadsets(keeps: (headset: string) => boolean): void {
        choices.picks = choices.picks.filter((pick) => keeps(pick.key))
        choices.measures = new Map([...choices.measures].filter(([headset]) => keeps(headset)))
    }

    function nextMeasureSlot(headset: string): number | undefined {
        const own = slotOf(choices.picks, headset)
        const measures = choices.measures.get(headset) ?? []

        return own !== undefined && !measures.some((pick) => pick.slot === own) ? own : freeSlot(takenSlots())
    }

    function untickMeasure(headset: string, issue: number): void {
        const measures = choices.measures.get(headset)

        if (measures !== undefined) setMeasures(headset, measures.filter((pick) => pick.key !== String(issue)))
    }

    function toggleMeasure(headset: string, issue: number): void {
        const measures = choices.measures.get(headset) ?? []
        const key = String(issue)

        if (measures.some((pick) => pick.key === key)) {
            untickMeasure(headset, issue)
            return
        }
        const slot = nextMeasureSlot(headset)

        if (slot !== undefined) setMeasures(headset, [...measures, { key, slot }])
    }

    function tickMeasureAlone(headset: string, issue: number): void {
        const slot = slotOf(choices.picks, headset)

        if (slot !== undefined) setMeasures(headset, [{ key: String(issue), slot }])
    }

    function tickMeasureBeside(headset: string, issue: number): void {
        const measures = choices.measures.get(headset)
        const key = String(issue)

        if (measures?.some((pick) => pick.key === key) === true) return
        const slot = measures === undefined ? freeSlot(takenSlots()) : nextMeasureSlot(headset)

        if (slot !== undefined) setMeasures(headset, [...(measures ?? []), { key, slot }])
    }

    const actions: CompareActions = {
        setMeasures,
        chooseTool,
        slotsFull,
        pickHeadset,
        toggleHeadset,
        keepHeadsets,
        nextMeasureSlot,
        untickMeasure,
        toggleMeasure,
        tickMeasureAlone,
        tickMeasureBeside,
    }

    return Object.assign(choices, actions)
}

export const compareStateKey: InjectionKey<CompareState> = Symbol('compare state')

/** Shares `state` with every component below the caller's. */
export function provideCompareState(state: CompareState): void {
    provide(compareStateKey, state)
}

export function useCompareState(): CompareState {
    return injectProvided(compareStateKey, 'compare state')
}
