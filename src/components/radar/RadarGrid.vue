<script setup lang="ts">
/** The radar's rings, labelled every 30°, and its spokes, named by direction. */
import { spokesOf, type Ring } from '../../lib/radarGeometry.ts'
import { useMessages } from '../../i18n/useMessages.ts'

defineProps<{ readonly rings: readonly Ring[] }>()

const directionNames = useMessages().directions.short
const spokes = spokesOf()
</script>

<template>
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
        >{{ directionNames[spoke.direction] }}</text>
    </g>
</template>

<style scoped>
.ring,
.spoke {
  fill: none;
  stroke: var(--grid);
  stroke-width: 0.6;
}
.ring.major {
  stroke-width: 1.1;
}
/* The chart's root carries `on-scene` while a scene shows behind the grid. */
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
</style>
