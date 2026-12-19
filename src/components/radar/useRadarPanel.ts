/**
 * The radar panel's logic, apart from its template: what the chart, its legend and the keys under
 * it draw for the radar's settings, the series a legend entry points at, and the enlarged panel,
 * which Escape closes and which never stays enlarged once the panel is gone.
 */

import { computed, onScopeDispose, ref, type ComputedRef, type Ref } from 'vue'
import {
    chartCurvesOf,
    chartOutlinesOf,
    drawnSeriesOf,
    outlinedSeriesOf,
    renderedNotesOf,
    sceneViewOf,
    shapedSeriesOf,
    showsOneEyeIn,
    showsUnmeasuredIn,
    throughSeriesOf,
    type ChartCurve,
    type ChartOutline,
    type RenderedNote,
    type SceneView,
    type ShapedSeries,
} from './radarDrawing.ts'
import type { RadarSeries } from './radarSeries.ts'
import { useCompareState, type CompareChoices } from '../../state/compareState.ts'
import { usePageBrowser } from '../../state/pageBrowser.ts'
import { wordsFor } from '../../i18n/messages.ts'
import { aroundValue } from '../../i18n/sentences.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { formatDegrees } from '../../lib/degrees.ts'
import { eyeModeFor, type EyeMode } from '../../lib/fovStats.ts'
import { sceneNames, type SceneName } from '../../lib/scene.ts'
import { readsOwnEdges, showsRenderedAverage, toolNameOf, type Gaze, type Tool } from '../../lib/submission.ts'

export interface RadarPanelOptions {
    readonly series: () => readonly RadarSeries[]
    readonly tool: () => Tool
}

/** An outline's note, cut around its model's unit warning, when it has one, for the warning colour. */
export type WarnedNote = RenderedNote & { readonly before: string; readonly warning: string | null; readonly after: string }

export interface RadarPanel {
    /** The radar's settings, shared with Compare and the headset pages. */
    readonly radar: CompareChoices['radar']
    readonly eyeMode: ComputedRef<EyeMode>
    /** "What you see" is shown: chosen, and some shape drawn to look through. */
    readonly seeing: ComputedRef<boolean>
    readonly through: ComputedRef<ShapedSeries | undefined>
    readonly throughGaze: ComputedRef<Gaze | 'mixed'>
    readonly curves: ComputedRef<ChartCurve[]>
    readonly outlines: ComputedRef<ChartOutline[]>
    readonly sceneProps: ComputedRef<SceneView>
    readonly toolName: ComputedRef<string>
    readonly showsUnmeasured: ComputedRef<boolean>
    readonly showsOneEye: ComputedRef<boolean>
    readonly viewOptions: readonly { readonly value: 'shape' | 'see'; readonly label: string }[]
    readonly sceneOptions: readonly { readonly value: SceneName; readonly label: string }[]
    readonly throughOptions: ComputedRef<{ value: string; label: string }[]>
    readonly renderedNotes: ComputedRef<WarnedNote[]>
    /** The key of the series pointed at in the legend or the outline notes, which the chart draws bolder. */
    readonly highlighted: Readonly<Ref<string | null>>
    readonly pointAt: (key: string) => void
    readonly pointAway: () => void
    readonly lookThrough: (key: string) => void
    readonly toggleEnlarged: () => void
}

export function useRadarPanel({ series, tool }: RadarPanelOptions): RadarPanel {
    const compareState = useCompareState()
    const browser = usePageBrowser()
    const words = useMessages().radar
    const radar = compareState.radar

    const eyeMode = computed(() => eyeModeFor(tool(), radar.eye))

    const withShapes = computed(() => shapedSeriesOf(series(), radar.showMean))
    const seeing = computed(() => radar.view === 'see' && withShapes.value.length > 0)
    const through = computed(() => throughSeriesOf(withShapes.value, radar.through))
    const throughGaze = computed(() => through.value?.gaze ?? 'mixed')

    const drawnSeries = computed(() => drawnSeriesOf(series(), radar.showMean))
    const curves = computed(() => chartCurvesOf(drawnSeries.value, { eyeMode: eyeMode.value, seeing: seeing.value, through: through.value?.key }))
    const outlinesShown = computed(() => ({
        average: showsRenderedAverage(tool()) && radar.showRenderedAverage,
        own: readsOwnEdges(tool()) && radar.showRenderedOwn,
    }))
    const outlined = computed(() => outlinedSeriesOf(series(), drawnSeries.value, outlinesShown.value))
    const outlines = computed(() => chartOutlinesOf(outlined.value, eyeMode.value))

    const sceneProps = computed(() =>
        sceneViewOf({ seeing: seeing.value, through: through.value, curves: curves.value, scene: radar.scene, eyeMode: eyeMode.value }),)

    const toolName = computed(() => toolNameOf(tool()))
    const showsUnmeasured = computed(() => showsUnmeasuredIn(curves.value, sceneProps.value.bothEyes))
    const showsOneEye = computed(() => showsOneEyeIn(curves.value))

    const viewOptions = [
        { value: 'shape', label: words.views.shape },
        { value: 'see', label: words.views.see },
    ] as const
    const sceneOptions = sceneNames.map((name) => ({ value: name, label: wordsFor(words.sceneNames, name) }))
    const throughOptions = computed(() => withShapes.value.map((item) => ({ value: item.key, label: item.name })))

    const renderedNotes = computed(() =>
        renderedNotesOf(outlined.value).map((note) => {
            if (note.unitDifference === null) return { ...note, before: note.text, warning: null, after: '' }
            const warning = words.unitWarning({ degrees: formatDegrees(note.unitDifference) })

            return { ...note, ...aroundValue((value) => words.noteWithWarning({ note: note.text, warning: value })), warning }
        }),)

    const highlighted = ref<string | null>(null)
    const pointAt = (key: string): void => {
        highlighted.value = key
    }
    const pointAway = (): void => {
        highlighted.value = null
    }

    const lookThrough = (key: string): void => {
        radar.through = key
    }
    const toggleEnlarged = (): void => {
        radar.enlarged = !radar.enlarged
    }

    // Page-wide: a click on the dimmed margin around the enlarged panel moves focus out of it.
    // Both end with the scope, which also ends when a setup never mounts.
    onScopeDispose(
        browser.onKeyDown((event) => {
            if (event.key === 'Escape') radar.enlarged = false
        }),
    )
    onScopeDispose(() => {
        radar.enlarged = false
    })

    return {
        radar,
        eyeMode,
        seeing,
        through,
        throughGaze,
        curves,
        outlines,
        sceneProps,
        toolName,
        showsUnmeasured,
        showsOneEye,
        viewOptions,
        sceneOptions,
        throughOptions,
        renderedNotes,
        highlighted,
        pointAt,
        pointAway,
        lookThrough,
        toggleEnlarged,
    }
}
