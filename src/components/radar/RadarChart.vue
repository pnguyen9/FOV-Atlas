<script setup lang="ts">
/**
 * The radar: each shape's distance from the centre is the angle from straight ahead, the same in
 * every direction. With a scene, the window shape is cut out of it: clear inside, dimmed outside.
 */
import { computed, ref, useId, watch } from 'vue'
import { largestAngle } from '../../lib/fovStats.ts'
import {
  directionPoint,
  plotRadius,
  radarHalfSize,
  radialScale,
  reachOf,
  outlinePath,
  ringsOf,
  shapeCurve,
  shapePath,
  shapePoints,
  spokesOf,
  tooltipBox,
  tooltipFontSize,
  type TooltipBox,
} from '../../lib/radarGeometry.ts'
import { photoLimitDegrees, sceneOf, sceneShapes, type SceneName } from '../../lib/scene.ts'
import type { EyeMeasure } from '../../lib/submission.ts'
import { wordsFor } from '../../i18n/messages.ts'
import { dotLabel } from '../../i18n/sentences.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import type { ChartCurve, ChartOutline } from './radarDrawing.ts'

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
const clipId = useId()
const skyId = useId()

const reach = computed(() => {
  const outlineDegrees = props.outlines.flatMap(({ outlines }) => outlines.flatMap((points) => points.map(({ degrees }) => degrees)))
  const oneEye = props.curves.flatMap((curve) => curve.oneEye)
  return reachOf(Math.max(largestAngle(props.curves.map((curve) => curve.shape), oneEye), ...outlineDegrees))
})
const scale = computed(() => radialScale(reach.value))
const rings = computed(() => ringsOf(reach.value, scale.value))
const spokes = spokesOf()

/** How far outside its dot the eye letter of a one-eye angle sits. */
const oneEyeLabelGap = 11

/** The label shown beside a dot while it is pointed at, coloured like its curve. */
interface DotTip {
  readonly colourClass: string
  readonly text: string
  readonly box: TooltipBox
}

const drawnCurves = computed(() =>
  props.curves.map((curve) => ({
    ...curve,
    ...shapeCurve(curve.shape, scale.value),
    points: shapePoints(curve.shape, scale.value).map((point) => {
      const text = dotLabel(radarWords, point.direction, point.degrees)
      const tip: DotTip = { colourClass: curve.colourClass, text, box: tooltipBox(point, text) }
      return { ...point, tip, title: radarWords.dotTitle({ series: curve.label, dot: text }) }
    }),
    oneEyeDots: curve.oneEye.map(({ eye, direction, degrees }) => {
      const distance = scale.value(degrees)
      const dot = directionPoint(direction, distance)
      const text = dotLabel(radarWords, direction, degrees, eye)
      return {
        key: `${eye}-${direction}`,
        dot,
        label: directionPoint(direction, distance + oneEyeLabelGap),
        letter: wordsFor(radarWords.eyeLetters, eye),
        title: radarWords.dotTitle({ series: curve.label, dot: text }),
        tip: { colourClass: curve.colourClass, text, box: tooltipBox(dot, text) } satisfies DotTip,
      }
    }),
  })),
)

/** The highlighted key while something drawn has it: a legend entry can outlive its curve for a moment. */
const lit = computed(() => {
  const key = props.highlighted ?? null
  return props.curves.some((curve) => curve.key === key) || props.outlines.some((outline) => outline.key === key) ? key : null
})
const litClass = (key: string): { lit: boolean; faded: boolean } => ({ lit: lit.value === key, faded: lit.value !== null && lit.value !== key })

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
const drawnOutlines = computed(() =>
  props.outlines.map((outline) => ({ ...outline, paths: outline.outlines.map((points) => outlinePath(points, scale.value)) })),
)

/** Apart from the scene view, so a new window, or new curves that keep the scale, don't project the scene again. */
const sketchShapes = computed(() => {
  if (props.scene === null) return []
  const scene = sceneOf(props.scene)
  return scene.kind === 'sketch' ? sceneShapes(scene, scale.value) : []
})

const sceneView = computed(() => {
  if (props.scene === null || props.window === null) return null
  const scene = sceneOf(props.scene)
  const outside = `M${String(-plotRadius)},${String(-plotRadius)}h${String(2 * plotRadius)}v${String(2 * plotRadius)}h${String(-2 * plotRadius)}Z`
  return {
    photo: scene.kind === 'photo' ? { href: `${import.meta.env.BASE_URL}${scene.photo}`, radius: scale.value(photoLimitDegrees) } : null,
    shapes: sketchShapes.value,
    sky: scene.sky,
    ground: scene.ground,
    dimmer: `${outside} ${shapePath(props.window, scale.value)}`,
    bothEyes: props.bothEyes === null ? [] : shapeCurve(props.bothEyes, scale.value).spans,
  }
})

const viewBox = `${String(-radarHalfSize)} ${String(-radarHalfSize)} ${String(2 * radarHalfSize)} ${String(2 * radarHalfSize)}`
</script>

<template>
  <svg
    class="radar-chart"
    :class="{ 'on-scene': sceneView !== null }"
    :viewBox="viewBox"
    role="img"
    :aria-label="radarWords.chartLabel"
    @pointerdown.capture="pointedTip = null"
  >
    <template v-if="sceneView !== null">
      <defs>
        <clipPath :id="clipId">
          <circle :r="plotRadius" />
        </clipPath>
        <linearGradient
          :id="skyId"
          x1="0"
          y1="0"
          x2="0"
          y2="1"
        >
          <stop
            offset="0"
            :stop-color="sceneView.sky[0]"
          />
          <stop
            offset="1"
            :stop-color="sceneView.sky[1]"
          />
        </linearGradient>
      </defs>
      <g
        class="scene"
        :clip-path="`url(#${clipId})`"
      >
        <rect
          :x="-plotRadius"
          :y="-plotRadius"
          :width="2 * plotRadius"
          :height="plotRadius"
          :fill="`url(#${skyId})`"
        />
        <rect
          :x="-plotRadius"
          y="0"
          :width="2 * plotRadius"
          :height="plotRadius"
          :fill="sceneView.ground"
        />
        <image
          v-if="sceneView.photo !== null"
          :href="sceneView.photo.href"
          :x="-sceneView.photo.radius"
          :y="-sceneView.photo.radius"
          :width="2 * sceneView.photo.radius"
          :height="2 * sceneView.photo.radius"
          preserveAspectRatio="none"
        />
        <path
          v-for="(shape, shapeIndex) in sceneView.shapes"
          :key="shapeIndex"
          :d="shape.path"
          :fill="shape.fill"
          :stroke="shape.stroke"
          :stroke-width="shape.strokeWidth"
          :stroke-opacity="shape.strokeOpacity"
        />
        <path
          class="dimmer"
          :d="sceneView.dimmer"
          fill-rule="evenodd"
        />
      </g>
    </template>
    <g class="grid">
      <circle
        v-for="ring in rings"
        :key="ring.degrees"
        class="ring"
        :class="{ major: ring.major }"
        :r="ring.radius"
      />
      <line
        v-for="spoke in spokes"
        :key="spoke.direction"
        class="spoke"
        x1="0"
        y1="0"
        :x2="spoke.end.screenX"
        :y2="spoke.end.screenY"
      />
      <template
        v-for="ring in rings"
        :key="`label-${ring.degrees}`"
      >
        <text
          v-if="ring.major"
          class="ring-label"
          x="3"
          :y="-ring.radius - 3"
        >{{ ring.degrees }}°</text>
      </template>
      <text
        v-for="spoke in spokes"
        :key="`label-${spoke.direction}`"
        class="spoke-label"
        :x="spoke.label.screenX"
        :y="spoke.label.screenY"
      >{{ radarWords.spokeNames[spoke.direction] }}</text>
    </g>
    <g
      v-for="outline in drawnOutlines"
      :key="`rendered-${outline.key}`"
      class="rendered"
      :class="[outline.colourClass, litClass(outline.key)]"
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
      v-for="(span, spanIndex) in sceneView?.bothEyes ?? []"
      :key="`both-eyes-${spanIndex}`"
      class="both-eyes"
      :class="{ unmeasured: !span.measured }"
      :d="span.path"
    />
    <circle
      class="centre"
      r="2.5"
    />
    <g
      v-if="pointedTip !== null"
      class="tooltip"
      :class="pointedTip.colourClass"
      aria-hidden="true"
    >
      <rect
        :x="pointedTip.box.left"
        :y="pointedTip.box.top"
        :width="pointedTip.box.width"
        :height="pointedTip.box.height"
        rx="4"
      />
      <text
        :x="pointedTip.box.textX"
        :y="pointedTip.box.textY"
        :font-size="tooltipFontSize"
      >{{ pointedTip.text }}</text>
    </g>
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
.ring,
.spoke {
  fill: none;
  stroke: var(--grid);
  stroke-width: 0.6;
}
.ring.major {
  stroke-width: 1.1;
}
.on-scene .ring,
.on-scene .spoke {
  stroke: rgb(255 255 255 / 0.28);
}
.ring-label {
  font-size: 10px;
  fill: var(--muted);
}
.on-scene .ring-label {
  fill: rgb(255 255 255 / 0.8);
}
.spoke-label {
  font-size: 12px;
  fill: var(--muted);
  text-anchor: middle;
  dominant-baseline: middle;
}
.dimmer {
  fill: #000;
  fill-opacity: 0.8;
}
.curve .area {
  fill: none;
  stroke: none;
}
/* Only the dots answer the pointer, so a shape drawn over another never hides its dots. */
.curve .area,
.curve .edge,
.rendered path,
.both-eyes,
.tooltip {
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
.tooltip rect {
  fill: var(--surface);
  stroke: var(--series);
  stroke-width: 1.5;
}
.tooltip text {
  fill: var(--text);
  text-anchor: middle;
  dominant-baseline: central;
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
