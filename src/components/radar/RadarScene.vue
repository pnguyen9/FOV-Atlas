<script setup lang="ts">
/** The scene behind the radar's curves, clipped to the plot and dimmed outside the window. */
import { useId } from 'vue'
import { plotRadius } from '../../lib/radarGeometry.ts'
import type { SceneLayer } from './radarPlot.ts'

defineProps<{ readonly layer: SceneLayer }>()

const clipId = useId()
const skyId = useId()
</script>

<template>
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
                :stop-color="layer.sky[0]"
            />
            <stop
                offset="1"
                :stop-color="layer.sky[1]"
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
            :fill="layer.ground"
        />
        <image
            v-if="layer.photo !== null"
            :href="layer.photo.href"
            :x="-layer.photo.radius"
            :y="-layer.photo.radius"
            :width="2 * layer.photo.radius"
            :height="2 * layer.photo.radius"
            preserveAspectRatio="none"
        />
        <path
            v-for="(shape, shapeIndex) in layer.shapes"
            :key="shapeIndex"
            :d="shape.path"
            :fill="shape.fill"
            :stroke="shape.stroke"
            :stroke-width="shape.strokeWidth"
            :stroke-opacity="shape.strokeOpacity"
        />
        <path
            class="dimmer"
            :d="layer.dimmer"
            fill-rule="evenodd"
        />
    </g>
</template>

<style scoped>
.dimmer {
  fill: #000;
  fill-opacity: 0.8;
}
</style>
