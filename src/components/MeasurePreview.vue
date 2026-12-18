<script setup lang="ts">
/**
 * The shape of one measure, both eyes drawn over each other as the wearer sees them, with the
 * figures of both eyes the site shows for a single measure, for tools whose angles all start
 * straight ahead of the head. Angles are plotted at their distance from the centre, straight
 * ahead, up at the top and the wearer's left on the left.
 */
import { computed } from 'vue'
import { useMessages } from '../i18n/useMessages.ts'
import { formatDegrees } from '../lib/degrees.ts'
import { largestAngle } from '../lib/fovStats.ts'
import { radialScale, ringsOf, shapePoints } from '../lib/radarGeometry.ts'
import { bothEyeFiguresOf } from '../lib/figures.ts'
import type { EyeMeasure, EyeMeasures } from '../lib/submission.ts'

const props = defineProps<{ readonly measures: EyeMeasures }>()

const words = useMessages().measurePreview

const radius = 90
const ringStepDegrees = 30

const scaleDegrees = computed(() => Math.max(ringStepDegrees * 3, largestAngle([props.measures.left, props.measures.right])))
const scale = computed(() => radialScale(scaleDegrees.value, radius))

const rings = computed(() => ringsOf(scaleDegrees.value, scale.value, ringStepDegrees))

const outline = (eye: EyeMeasure): string =>
    shapePoints(eye, scale.value)
        .map((point) => `${point.screenX.toFixed(1)},${point.screenY.toFixed(1)}`)
        .join(' ')

const outlines = computed(() => ({ left: outline(props.measures.left), right: outline(props.measures.right) }))
const figures = computed(() => {
    const binocular = bothEyeFiguresOf(props.measures)

    return [
        { label: words.figures.horizontal, value: binocular.horizontal },
        { label: words.figures.vertical, value: binocular.vertical },
        { label: words.figures.overlap, value: binocular.overlap },
    ].filter((figure) => figure.value !== undefined)
})
</script>

<template>
    <figure class="measure-preview">
        <svg
            viewBox="-100 -100 200 200"
            role="img"
            :aria-label="words.label"
        >
            <circle
                v-for="ring in rings"
                :key="ring.degrees"
                class="ring"
                :r="ring.radius"
            />
            <line
                class="axis"
                x1="-95"
                y1="0"
                x2="95"
                y2="0"
            />
            <line
                class="axis"
                x1="0"
                y1="-95"
                x2="0"
                y2="95"
            />
            <polygon
                class="eye left-eye"
                :points="outlines.left"
            />
            <polygon
                class="eye right-eye"
                :points="outlines.right"
            />
        </svg>
        <figcaption>
            <span class="legend left-eye">{{ words.leftEye }}</span>
            <span class="legend right-eye">{{ words.rightEye }}</span>
            <span class="muted small">{{ words.rings({ degrees: ringStepDegrees }) }}</span>
        </figcaption>
        <dl class="figures">
            <div
                v-for="figure in figures"
                :key="figure.label"
            >
                <dt>{{ figure.label }}</dt>
                <dd>{{ formatDegrees(figure.value) }}</dd>
            </div>
        </dl>
    </figure>
</template>

<style scoped>
.measure-preview {
  margin: 16px 0 0;
}
svg {
  display: block;
  width: 100%;
  max-width: 320px;
  margin: 0 auto;
}
.ring {
  fill: none;
  stroke: var(--grid);
}
.axis {
  stroke: var(--grid);
  stroke-dasharray: 2 3;
}
.eye {
  fill-opacity: 0.15;
  stroke-width: 1.5;
}
polygon.left-eye {
  fill: var(--left-eye);
  stroke: var(--left-eye);
}
polygon.right-eye {
  fill: var(--right-eye);
  stroke: var(--right-eye);
  stroke-dasharray: 5 3;
}
figcaption {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px 16px;
  margin-top: 8px;
  font-size: 13px;
}
.legend::before {
  content: '';
  display: inline-block;
  width: 18px;
  margin-right: 6px;
  vertical-align: middle;
  border-top: 2px solid;
}
.legend.left-eye::before {
  border-top-color: var(--left-eye);
}
.legend.right-eye::before {
  border-top-style: dashed;
  border-top-color: var(--right-eye);
}
.figures {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 10px;
  margin: 14px 0 0;
}
.figures div {
  background: var(--surface-2);
  border-radius: 10px;
  padding: 8px 12px;
}
dt {
  font-size: 12px;
  color: var(--muted);
}
dd {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}
</style>
