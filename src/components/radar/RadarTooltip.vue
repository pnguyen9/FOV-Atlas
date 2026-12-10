<script setup lang="ts">
/** A dot's label beside it, coloured like its curve; screen readers read the dot's title. */
import { tooltipFontSize } from '../../lib/radarGeometry.ts'
import type { DotTip } from './radarPlot.ts'

defineProps<{ readonly tip: DotTip }>()
</script>

<template>
    <g
        class="tooltip"
        :class="tip.colourClass"
        aria-hidden="true"
    >
        <rect
            :x="tip.box.left"
            :y="tip.box.top"
            :width="tip.box.width"
            :height="tip.box.height"
            rx="4"
        />
        <text
            :x="tip.box.textX"
            :y="tip.box.textY"
            :font-size="tooltipFontSize"
        >{{ tip.text }}</text>
    </g>
</template>

<style scoped>
.tooltip {
  pointer-events: none;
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
</style>
