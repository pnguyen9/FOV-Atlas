<script setup lang="ts">
/**
 * The radar card shared by Compare and the headset pages: the chart, its legend, and the "What
 * you see" view, where a generic scene is drawn in the chart's own projection and seen through one
 * series' shape. Pointing at a legend entry draws its line bolder on the chart.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import RadarChart from './RadarChart.vue'
import SegmentedControl from '../SegmentedControl.vue'
import { colourClass, type ChartCurve, type ChartOutline, type RadarSeries } from './radarSeries.ts'
import { useCompareState } from '../../state/compareState.ts'
import { wordsFor } from '../../i18n/messages.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { pictureOutline } from '../../lib/ceiling.ts'
import { eyeModeFor, eyeView, type EyeMode } from '../../lib/fovStats.ts'
import { issueUrl } from '../../lib/issueForm.ts'
import { hasUnmeasured } from '../../lib/radarGeometry.ts'
import { sceneNames, type SceneName } from '../../lib/scene.ts'
import { showsRenderedAverage, toolNameOf, type Eye, type EyeMeasure, type EyeMeasures, type Tool } from '../../lib/submission.ts'

const props = defineProps<{
  readonly series: readonly RadarSeries[]
  readonly tool: Tool
  /** Shown when there is nothing to draw. */
  readonly emptyText: string
}>()

const compareState = useCompareState()
const messages = useMessages()

const eyeMode = computed(() => eyeModeFor(props.tool, compareState.radar.eye))

const withShapes = computed(() =>
  props.series.flatMap((item) => (item.measures === null ? [] : [{ ...item, measures: item.measures }])),
)
const seeing = computed(() => compareState.radar.view === 'see' && withShapes.value.length > 0)
const through = computed(() => withShapes.value.find((item) => item.key === compareState.radar.through) ?? withShapes.value[0])

const showsMeans = computed(() => compareState.radar.showMean && !seeing.value)

const viewOf = (measures: EyeMeasures) => eyeView(measures, eyeMode.value)

/** The series drawn, each with its main shape when it has one and its mean when asked. */
const drawnSeries = computed(() =>
  props.series.flatMap((item) => {
    const meanMeasures = showsMeans.value ? item.meanMeasures : null
    return item.measures === null && meanMeasures === null ? [] : [{ ...item, meanMeasures }]
  }),
)

const curves = computed<ChartCurve[]>(() =>
  drawnSeries.value.flatMap((item) => {
    const shared = { colourClass: colourClass(item.colour), dashed: item.dashed === true }
    const main: ChartCurve[] =
      item.measures === null
        ? []
        : [
            {
              ...shared,
              key: item.key,
              label: item.label,
              drawn: item.drawn,
              ...viewOf(item.measures),
              filled: !seeing.value,
              emphasised: seeing.value && item.key === through.value?.key,
              mean: false,
            },
          ]
    if (item.meanMeasures === null) return main
    const meanCurve: ChartCurve = {
      ...shared,
      key: `${item.key}:mean`,
      label: item.meanLabel,
      drawn: null,
      shape: viewOf(item.meanMeasures).shape,
      oneEye: [],
      filled: false,
      emphasised: false,
      mean: true,
    }
    return [...main, meanCurve]
  }),
)
const showsOutlines = computed(() => showsRenderedAverage(props.tool) && compareState.radar.showRendered)
/** Union and overlap show both eyes' pictures: their union and overlap are then plain to see. */
const eyesShown = computed<readonly Eye[]>(() => {
  if (eyeMode.value === 'left' || eyeMode.value === 'right') return [eyeMode.value]
  return ['left', 'right']
})
/** An outline is drawn only next to a shape: a group with no matching measure has none. */
const outlined = computed(() => {
  if (!showsOutlines.value) return []
  const drawnKeys = new Set(drawnSeries.value.map((item) => item.key))
  return props.series.filter((item) => drawnKeys.has(item.key) || item.outlineAlone === true)
})
const outlines = computed<ChartOutline[]>(() =>
  outlined.value.flatMap(({ key, colour, rendered }) => {
    if (rendered === undefined) return []
    const pictures = eyesShown.value.flatMap((eye) => {
      const points = pictureOutline(eye === 'left' ? rendered.left : rendered.right, rendered.turn, eye)
      return points === null ? [] : [points]
    })
    return pictures.length === 0 ? [] : [{ key, colourClass: colourClass(colour), outlines: pictures }]
  }),
)

function bothEyesOf(measures: EyeMeasures): EyeMeasure | null {
  return eyeMode.value === 'union' ? eyeView(measures, 'overlap').shape : null
}

const sceneProps = computed(() => {
  const shown = through.value
  const windowShape = curves.value.find((curve) => curve.key === shown?.key)?.shape
  if (!seeing.value || shown === undefined || windowShape === undefined) return { scene: null, window: null, bothEyes: null }
  return { scene: compareState.radar.scene, window: windowShape, bothEyes: bothEyesOf(shown.measures) }
})

const toolName = computed(() => toolNameOf(props.tool))
const showsUnmeasured = computed(() =>
  [...curves.value.map((curve) => curve.shape), sceneProps.value.bothEyes].some((shape) => shape !== null && hasUnmeasured(shape)),
)
const showsOneEye = computed(() => curves.value.some((curve) => curve.oneEye.length > 0))

const eyeWords: Readonly<Record<EyeMode, string>> = {
  union: 'what either eye sees',
  together: 'both eyes together',
  overlap: 'only what both eyes see',
  left: 'left eye',
  right: 'right eye',
}

const viewOptions = [
  { value: 'shape', label: 'Shape' },
  { value: 'see', label: 'What you see' },
] as const
const sceneOptions = sceneNames.map((name: SceneName) => ({ value: name, label: wordsFor(messages.radar.sceneNames, name) }))
const throughOptions = computed(() => withShapes.value.map((item) => ({ value: item.key, label: item.name })))

const renderedNotes = computed(() =>
  outlined.value.flatMap((item) =>
    item.renderedNote === '' ? [] : [{ key: item.key, colour: colourClass(item.colour), text: item.renderedNote, warning: item.unitDifference === null ? null : messages.renderedAverage.unitDifference(item.unitDifference) }],
  ),
)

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
onMounted(() => {
  window.addEventListener('keydown', closeOnEscape)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', closeOnEscape)
  compareState.radar.enlarged = false
})
</script>

<template>
  <section
    class="card radar-panel"
    :class="{ enlarged: compareState.radar.enlarged }"
    aria-label="Radar"
  >
    <div class="view-bar">
      <SegmentedControl
        v-model="compareState.radar.view"
        label="Show the radar as"
        :options="viewOptions"
      />
      <SegmentedControl
        v-if="compareState.radar.view === 'see'"
        v-model="compareState.radar.scene"
        label="Scene"
        :options="sceneOptions"
      />
      <button
        type="button"
        class="button ghost"
        :title="compareState.radar.enlarged ? 'Back to the page (Esc)' : 'Fill the window'"
        @click="compareState.radar.enlarged = !compareState.radar.enlarged"
      >
        {{ compareState.radar.enlarged ? '✕ Close' : '⤢ Enlarge' }}
      </button>
    </div>
    <div
      v-if="seeing && throughOptions.length > 1"
      class="control-group"
    >
      <div class="field-label">
        Looking through
      </div>
      <SegmentedControl
        :model-value="through?.key ?? ''"
        label="Looking through"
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
            :title="`GitHub issue #${curve.drawn.issue}`"
          >#{{ curve.drawn.issue }} by {{ curve.drawn.author }}</a></span>
        </li>
        <li v-if="sceneProps.bothEyes !== null">
          <span
            class="legend-line both-eyes"
            aria-hidden="true"
          />Seen by both eyes at once (3D)
        </li>
      </ul>
      <p
        v-if="showsMeans"
        class="small muted line-key"
      >
        Solid lines are single measures, dash-dotted lines the mean in each direction{{
          renderedNotes.length > 0 ? ', and dotted lines the rendered field of view' : ''
        }}.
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
          />Short dashes mark directions {{ toolName }} doesn't measure: the line there just joins the measured points on
          either side.
        </span>
        <span
          v-if="showsOneEye"
          class="key-item"
        >
          <span
            class="one-eye-key"
            aria-hidden="true"
          >L</span><span
            class="one-eye-key"
            aria-hidden="true"
          >R</span> Angles measured on one eye only. Union and overlap use only the directions measured on both
          eyes.
        </span>
      </p>
      <div
        v-if="renderedNotes.length > 0"
        class="small muted rendered-notes"
      >
        <p>The dotted outlines show the rendered field of view around each eye's picture:</p>
        <ul>
          <li
            v-for="note in renderedNotes"
            :key="note.key"
            :class="note.colour"
            @pointerenter="pointAt(note.key)"
            @pointerleave="pointAway"
          >
            <span
              class="legend-line dotted"
              aria-hidden="true"
            />{{ note.text }}<span
              v-if="note.warning !== null"
              class="unit-warning"
            >. {{ note.warning }}.</span>
          </li>
        </ul>
      </div>
      <p
        v-if="seeing && through !== undefined"
        class="small muted"
      >
        The scene as you'd see it through {{ through.seeText }} ({{ eyeWords[eyeMode] }}), with your eyes fixed on the
        centre: the clear part is what you'd see, the dimmed part is cut off. Each ring is 10° further out, so the
        picture bends like a fisheye photo. The cockpit is a real 360° photo; the living room and the grid void are
        sketches.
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
