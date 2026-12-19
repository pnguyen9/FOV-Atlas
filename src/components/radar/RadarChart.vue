<script setup lang="ts">
/**
 * The radar: each shape's distance from the centre is the angle from straight ahead, the same in
 * every direction. With a scene, the window shape is cut out of it: clear inside, dimmed outside.
 */
import { computed, ref, watch } from 'vue'
import { radarHalfSize, radialScale, ringsOf } from '../../lib/radarGeometry.ts'
import type { SceneName } from '../../lib/scene.ts'
import type { EyeMeasure } from '../../lib/submission.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import type { ChartCurve, ChartOutline } from './radarDrawing.ts'
import {
    chartReachOf,
    drawnCurvesOf,
    drawnOutlinesOf,
    litClassOf,
    litKeyOf,
    sceneLayerOf,
    sketchShapesOf,
    type DotTip,
} from './radarPlot.ts'
import RadarGrid from './RadarGrid.vue'
import RadarScene from './RadarScene.vue'
import RadarTooltip from './RadarTooltip.vue'

const props = defineProps<{
    readonly curves: readonly ChartCurve[]
    readonly outlines: readonly ChartOutline[]
    readonly scene: SceneName | null
    /** The shape the scene is seen through; the scene is drawn only with one. */
    readonly window: EyeMeasure | null
    /** What both eyes see at once, marked over the scene. */
    readonly bothEyes: EyeMeasure | null
    /** The key of the curve or outline pointed at in the legend, drawn bolder while the others fade. */
    readonly highlighted?: string | null
}>()

const radarWords = useMessages().radar

const reach = computed(() => chartReachOf(props.curves, props.outlines))
const scale = computed(() => radialScale(reach.value))
const rings = computed(() => ringsOf(reach.value, scale.value))
const drawnCurves = computed(() => drawnCurvesOf(props.curves, scale.value, radarWords))
const drawnOutlines = computed(() => drawnOutlinesOf(props.outlines, scale.value))

const lit = computed(() => litKeyOf(props.highlighted ?? null, props.curves, props.outlines))
const litClass = (key: string): { lit: boolean; faded: boolean } => litClassOf(lit.value, key)

const pointedTip = ref<DotTip | null>(null)

watch(drawnCurves, () => {
    pointedTip.value = null
})
/**
 * A touch pointer leaves as soon as the finger lifts, so a tapped dot keeps its label until the
 * next tap on the chart; a mouse or pen keeps it only while over the dot.
 */
function leaveDot(event: PointerEvent): void {
    if (event.pointerType !== 'touch') pointedTip.value = null
}

/** Apart from the scene layer, so a new window, or new curves that keep the scale, don't project the scene again. */
const sketchShapes = computed(() => sketchShapesOf(props.scene, scale.value))
const sceneLayer = computed(() =>
    sceneLayerOf({
        view: { scene: props.scene, window: props.window, bothEyes: props.bothEyes },
        scale: scale.value,
        sketchShapes: sketchShapes.value,
        baseUrl: import.meta.env.BASE_URL,
    }),)

const viewBox = `${String(-radarHalfSize)} ${String(-radarHalfSize)} ${String(2 * radarHalfSize)} ${String(2 * radarHalfSize)}`
</script>

<template>
    <svg
        class="radar-chart"
        :class="{ 'on-scene': sceneLayer !== null }"
        :viewBox="viewBox"
        role="img"
        :aria-label="radarWords.chartLabel"
        @pointerdown.capture="pointedTip = null"
    >
        <RadarScene
            v-if="sceneLayer !== null"
            :layer="sceneLayer"
        />
        <RadarGrid :rings="rings" />
        <g
            v-for="outline in drawnOutlines"
            :key="`rendered-${outline.key}`"
            class="rendered"
            :class="[outline.colourClass, outline.kind, litClass(outline.key)]"
        >
            <path
                v-for="(path, pathIndex) in outline.paths"
                :key="pathIndex"
                :d="path"
            />
        </g>
        <g
            v-for="curve in drawnCurves"
            :key="curve.key"
            class="curve"
            :class="[
                curve.colourClass,
                litClass(curve.key),
                { filled: curve.filled, dashed: curve.dashed, emphasised: curve.emphasised, mean: curve.mean },
            ]"
        >
            <path
                class="area"
                :d="curve.path"
            />
            <path
                v-for="(span, spanIndex) in curve.spans"
                :key="spanIndex"
                class="edge"
                :class="{ unmeasured: !span.measured }"
                :d="span.path"
            />
            <g
                v-for="point in curve.points"
                :key="point.direction"
                class="point"
                @pointerenter="pointedTip = point.tip"
                @pointerdown="pointedTip = point.tip"
                @pointerleave="leaveDot"
            >
                <title>{{ point.title }}</title>
                <circle
                    class="hit"
                    :cx="point.screenX"
                    :cy="point.screenY"
                />
                <circle
                    :cx="point.screenX"
                    :cy="point.screenY"
                    r="4"
                />
            </g>
            <g
                v-for="oneEyeDot in curve.oneEyeDots"
                :key="oneEyeDot.key"
                class="one-eye"
                @pointerenter="pointedTip = oneEyeDot.tip"
                @pointerdown="pointedTip = oneEyeDot.tip"
                @pointerleave="leaveDot"
            >
                <title>{{ oneEyeDot.title }}</title>
                <circle
                    class="hit"
                    :cx="oneEyeDot.dot.screenX"
                    :cy="oneEyeDot.dot.screenY"
                />
                <circle
                    :cx="oneEyeDot.dot.screenX"
                    :cy="oneEyeDot.dot.screenY"
                    r="4.5"
                />
                <text
                    :x="oneEyeDot.label.screenX"
                    :y="oneEyeDot.label.screenY"
                >{{ oneEyeDot.letter }}</text>
            </g>
        </g>
        <path
            v-for="(span, spanIndex) in sceneLayer?.bothEyes ?? []"
            :key="`both-eyes-${spanIndex}`"
            class="both-eyes"
            :class="{ unmeasured: !span.measured }"
            :d="span.path"
        />
        <circle
            class="centre"
            r="2.5"
        />
        <RadarTooltip
            v-if="pointedTip !== null"
            :tip="pointedTip"
        />
    </svg>
</template>

<style scoped>
.radar-chart {
  display: block;
  width: 100%;
  max-width: 560px;
  margin: 0 auto;
  overflow: visible;
}
.curve .area {
  fill: none;
  stroke: none;
}
/* Only the dots answer the pointer, so a shape drawn over another never hides its dots. */
.curve .area,
.curve .edge,
.rendered path,
.both-eyes {
  pointer-events: none;
}
.curve.filled .area {
  fill: var(--series);
  fill-opacity: 0.1;
}
.curve .edge {
  fill: none;
  stroke: var(--series);
  stroke-width: 2;
  stroke-linejoin: round;
}
.curve.dashed .edge {
  stroke-dasharray: 7 4;
  stroke-width: 2.4;
}
.curve.emphasised .edge {
  stroke-width: 3;
}
.curve,
.rendered {
  transition: opacity 0.15s;
}
.faded {
  opacity: 0.3;
}
.curve.lit .edge {
  stroke-width: 3.6;
}
.rendered.lit path {
  stroke-width: 2.6;
  opacity: 1;
}
.curve .edge.unmeasured {
  stroke-width: 1.6;
  stroke-dasharray: 4 4;
  opacity: 0.75;
}
.curve.mean .edge {
  stroke-width: 1.5;
  stroke-dasharray: 9 3 2 3;
  opacity: 0.8;
}
/* A mean keeps its dash-dot where unmeasured, only fainter, so it never passes for the highest. */
.curve.mean .edge.unmeasured {
  stroke-width: 1.3;
  opacity: 0.5;
}
.curve.lit.mean .edge,
.curve.lit .edge.unmeasured {
  stroke-width: 2.6;
}
.curve.mean circle {
  display: none;
}
.curve circle {
  fill: var(--series);
  stroke: var(--surface);
  stroke-width: 2;
}
.curve .one-eye circle {
  fill: var(--surface);
  stroke: var(--series);
}
.one-eye text {
  font-size: 10px;
  font-weight: 600;
  fill: var(--series);
  stroke: var(--surface);
  stroke-width: 3;
  paint-order: stroke;
  text-anchor: middle;
  dominant-baseline: middle;
}
.rendered path {
  fill: none;
  stroke: var(--series);
  stroke-width: 1.6;
  stroke-dasharray: 1.5 4;
  stroke-linecap: round;
  opacity: 0.85;
}
.rendered.average path {
  stroke-dasharray: 4 4;
  stroke-linecap: butt;
}
.both-eyes {
  fill: none;
  stroke: #f5c542;
  stroke-width: 1.6;
  stroke-dasharray: 3 3;
}
.both-eyes.unmeasured {
  stroke-dasharray: 1.5 6;
  opacity: 0.75;
}
.centre {
  fill: var(--text);
}
/*
 * An invisible disc around each dot, after the dot styles so it stays invisible on every kind of
 * dot. A mouse gets a small one, so that a dot close to another curve's stays reachable; a finger
 * gets one wide enough to hit.
 */
.curve circle.hit {
  r: 6px;
  fill: transparent;
  stroke: none;
}
@media (pointer: coarse) {
  .curve circle.hit {
    r: 12px;
  }
}
</style>
