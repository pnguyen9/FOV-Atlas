<script setup lang="ts">
/**
 * The radar card shared by Compare and the headset pages: the chart, its legend, and the "What
 * you see" view, where a generic scene is drawn in the chart's own projection and seen through one
 * series' shape. Pointing at a legend entry draws its line bolder on the chart.
 */
import { computed, onBeforeUnmount, onScopeDispose, ref } from 'vue'
import RadarChart from './RadarChart.vue'
import SegmentedControl from '../SegmentedControl.vue'
import {
    chartCurvesOf,
    chartOutlinesOf,
    drawnShapesOf,
    outlinedSeriesOf,
    renderedNotesOf,
    sceneViewOf,
    seeingIn,
    shapedSeriesOf,
    showsOneEyeIn,
    showsUnmeasuredIn,
    throughGazeOf,
    throughSeriesOf,
} from './radarDrawing.ts'
import type { RadarSeries } from './radarSeries.ts'
import { useCompareState } from '../../state/compareState.ts'
import { usePageBrowser } from '../../state/pageBrowser.ts'
import { wordsFor } from '../../i18n/messages.ts'
import { aroundValue } from '../../i18n/sentences.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { formatDegrees } from '../../lib/degrees.ts'
import { eyeModeFor } from '../../lib/fovStats.ts'
import { issueUrl } from '../../lib/issueForm.ts'
import { sceneNames, type SceneName } from '../../lib/scene.ts'
import { showsRenderedAverage, toolNameOf, type Tool } from '../../lib/submission.ts'

const props = defineProps<{
    readonly series: readonly RadarSeries[]
    readonly tool: Tool
    /** Shown when there is nothing to draw. */
    readonly emptyText: string
}>()

const compareState = useCompareState()
const browser = usePageBrowser()
const words = useMessages().radar

const eyeMode = computed(() => eyeModeFor(props.tool, compareState.radar.eye))

const withShapes = computed(() => shapedSeriesOf(props.series, compareState.radar.showMean))
const seeing = computed(() => seeingIn(props.series, compareState.radar.view, compareState.radar.showMean))
const through = computed(() => throughSeriesOf(withShapes.value, compareState.radar.through))
const throughGaze = computed(() => (through.value === undefined ? 'mixed' : throughGazeOf(through.value, compareState.filters.gaze)))

const drawnSeries = computed(() => drawnShapesOf(props.series, compareState.radar))
const curves = computed(() => chartCurvesOf(drawnSeries.value, { eyeMode: eyeMode.value, seeing: seeing.value, through: through.value?.key }))
const showsOutlines = computed(() => showsRenderedAverage(props.tool) && compareState.radar.showRendered)
const outlined = computed(() => outlinedSeriesOf(props.series, drawnSeries.value, showsOutlines.value))
const outlines = computed(() => chartOutlinesOf(outlined.value, eyeMode.value))

const sceneProps = computed(() =>
    sceneViewOf({ seeing: seeing.value, through: through.value, curves: curves.value, scene: compareState.radar.scene, eyeMode: eyeMode.value }),)

const toolName = computed(() => toolNameOf(props.tool))
const showsUnmeasured = computed(() => showsUnmeasuredIn(curves.value, sceneProps.value.bothEyes))
const showsOneEye = computed(() => showsOneEyeIn(curves.value))

const viewOptions = [
    { value: 'shape', label: words.views.shape },
    { value: 'see', label: words.views.see },
] as const
const sceneOptions = sceneNames.map((name: SceneName) => ({ value: name, label: wordsFor(words.sceneNames, name) }))
const throughOptions = computed(() => withShapes.value.map((item) => ({ value: item.key, label: item.name })))

/** Each outline's note, with its model's unit warning, when it has one, set apart for the warning colour. */
const renderedNotes = computed(() =>
    renderedNotesOf(outlined.value).map((note) => {
        if (note.unitDifference === null) return { ...note, before: note.text, warning: null, after: '' }
        const warning = words.unitWarning({ degrees: formatDegrees(note.unitDifference) })

        return { ...note, ...aroundValue((value) => words.noteWithWarning({ note: note.text, warning: value })), warning }
    }),)

/** The key of the series pointed at in the legend or the outline notes, which the chart draws bolder. */
const highlighted = ref<string | null>(null)
const pointAt = (key: string): void => {
    highlighted.value = key
}
const pointAway = (): void => {
    highlighted.value = null
}

function closeOnEscape(event: KeyboardEvent): void {
    if (event.key === 'Escape') compareState.radar.enlarged = false
}
// Page-wide: a click on the dimmed margin around the enlarged panel moves focus out of it.
// Removed with the setup's scope, which also ends when a setup never mounts.
onScopeDispose(browser.onKeyDown(closeOnEscape))
onBeforeUnmount(() => {
    compareState.radar.enlarged = false
})
</script>

<template>
    <section
        class="card radar-panel"
        :class="{ enlarged: compareState.radar.enlarged }"
        :aria-label="words.panel"
    >
        <div class="view-bar">
            <SegmentedControl
                v-model="compareState.radar.view"
                :label="words.showAs"
                :options="viewOptions"
            />
            <SegmentedControl
                v-if="compareState.radar.view === 'see'"
                v-model="compareState.radar.scene"
                :label="words.scene"
                :options="sceneOptions"
            />
            <button
                type="button"
                class="button ghost"
                :title="compareState.radar.enlarged ? words.closeTitle : words.enlargeTitle"
                @click="compareState.radar.enlarged = !compareState.radar.enlarged"
            >
                {{ compareState.radar.enlarged ? words.close : words.enlarge }}
            </button>
        </div>
        <div
            v-if="seeing && throughOptions.length > 1"
            class="control-group"
        >
            <div class="field-label">
                {{ words.lookingThrough }}
            </div>
            <SegmentedControl
                :model-value="through?.key ?? ''"
                :label="words.lookingThrough"
                :options="throughOptions"
                @update:model-value="(key) => (compareState.radar.through = key)"
            />
        </div>
        <template v-if="curves.length > 0 || outlines.length > 0">
            <RadarChart
                :curves="curves"
                :outlines="outlines"
                v-bind="sceneProps"
                :highlighted="highlighted"
            />
            <ul class="legend">
                <li
                    v-for="curve in curves"
                    :key="curve.key"
                    :class="curve.colourClass"
                    @pointerenter="pointAt(curve.key)"
                    @pointerleave="pointAway"
                    @focusin="pointAt(curve.key)"
                    @focusout="pointAway"
                >
                    <svg
                        v-if="curve.mean"
                        class="legend-mean"
                        viewBox="0 0 24 4"
                        aria-hidden="true"
                    ><line
                        x1="0"
                        y1="2"
                        x2="24"
                        y2="2"
                    /></svg><span
                        v-else
                        class="legend-line"
                        :class="{ dashed: curve.dashed }"
                        aria-hidden="true"
                    />{{ curve.label }}<span v-if="curve.drawn !== null">: <a
                        :href="issueUrl(curve.drawn.issue)"
                        rel="noopener noreferrer"
                        :title="words.issueTitle({ issue: curve.drawn.issue })"
                    >{{ words.drawnBy({ issue: curve.drawn.issue, author: curve.drawn.author }) }}</a></span>
                </li>
                <li v-if="sceneProps.bothEyes !== null">
                    <span
                        class="legend-line both-eyes"
                        aria-hidden="true"
                    />{{ words.bothEyesKey }}
                </li>
            </ul>
            <p
                v-if="compareState.radar.showMean"
                class="small muted line-key"
            >
                {{ renderedNotes.length > 0 ? words.lineKeyWithRendered : words.lineKey }}
            </p>
            <p
                v-if="showsUnmeasured || showsOneEye"
                class="small muted line-key unmeasured-key"
            >
                <span
                    v-if="showsUnmeasured"
                    class="key-item"
                >
                    <span
                        class="legend-line unmeasured"
                        aria-hidden="true"
                    />{{ words.unmeasuredKey({ tool: toolName }) }}
                </span>
                <span
                    v-if="showsOneEye"
                    class="key-item"
                >
                    <span
                        class="one-eye-key"
                        aria-hidden="true"
                    >{{ words.eyeLetters.left }}</span><span
                        class="one-eye-key"
                        aria-hidden="true"
                    >{{ words.eyeLetters.right }}</span> {{ words.oneEyeKey }}
                </span>
            </p>
            <div
                v-if="renderedNotes.length > 0"
                class="small muted rendered-notes"
            >
                <p>{{ words.renderedNotesIntro }}</p>
                <ul>
                    <li
                        v-for="note in renderedNotes"
                        :key="note.key"
                        :class="note.colourClass"
                        @pointerenter="pointAt(note.key)"
                        @pointerleave="pointAway"
                    >
                        <span
                            class="legend-line dotted"
                            aria-hidden="true"
                        />{{ note.before }}<span
                            v-if="note.warning !== null"
                            class="unit-warning"
                        >{{ note.warning }}</span>{{ note.after }}
                    </li>
                </ul>
            </div>
            <p
                v-if="seeing && through !== undefined"
                class="small muted"
            >
                {{ words.sceneNote({ through: through.seeText, eyes: words.eyeWords[eyeMode], gaze: throughGaze }) }}
            </p>
        </template>
        <div
            v-else
            class="empty"
        >
            {{ emptyText }}
        </div>
    </section>
</template>

<style scoped>
.view-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: space-between;
  margin-bottom: 12px;
}
.radar-panel.enlarged {
  position: fixed;
  inset: 10px;
  z-index: 20;
  overflow: auto;
  box-shadow: 0 0 0 100vmax rgb(0 0 0 / 0.55);
}
.radar-panel.enlarged :deep(.radar-chart) {
  max-width: none;
  width: min(100%, calc(100vh - 220px));
}
.legend {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px 16px;
  list-style: none;
  padding: 0;
  margin: 8px 0 0;
  font-size: 13px;
}
.legend-line {
  display: inline-block;
  width: 24px;
  margin-right: 6px;
  vertical-align: middle;
  border-top: 2.5px solid var(--series);
}
.legend-mean {
  display: inline-block;
  width: 24px;
  height: 4px;
  margin-right: 6px;
  vertical-align: middle;
  overflow: visible;
}
.legend-mean line {
  stroke: var(--series);
  stroke-width: 2;
  stroke-dasharray: 6 2.5 1.5 2.5;
}
.line-key {
  text-align: center;
  margin: 6px 0 0;
}
.legend-line.dashed {
  border-top-style: dashed;
}
.legend-line.unmeasured {
  border-top: 1.6px dashed var(--muted);
}
.one-eye-key {
  display: inline-grid;
  place-items: center;
  width: 16px;
  height: 16px;
  margin-right: 4px;
  border: 1.5px solid var(--muted);
  border-radius: 50%;
  font-size: 10px;
  font-weight: 600;
  vertical-align: middle;
}
.key-item {
  display: block;
}
.one-eye-key + .one-eye-key {
  margin-right: 6px;
}
.legend-line.both-eyes {
  border-top: 2px dashed #f5c542;
}
.legend-line.dotted {
  border-top: 2px dotted var(--series);
}
.unit-warning {
  color: var(--warning, #b86e00);
}
.rendered-notes p {
  margin: 12px 0 4px;
}
.rendered-notes ul {
  list-style: none;
  padding: 0;
  margin: 0;
}
</style>
