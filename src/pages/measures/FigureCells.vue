<script setup lang="ts">
/** A measure's cells under its tool's figure columns (`measureListCells`); a cell with both eyes' figures wraps between them. */
import type { MeasureListCell } from '../columns.ts'

defineProps<{ readonly figures: readonly MeasureListCell[] }>()
</script>

<template>
    <td
        v-for="(figure, figureIndex) in figures"
        :key="figureIndex"
        :class="{ 'eye-pair': figure.parts.length > 1 }"
    >
        <span
            v-for="(value, valueIndex) in figure.parts"
            :key="valueIndex"
            class="figure-value"
        >{{ value }}</span>
    </td>
</template>

<style scoped>
.eye-pair {
  white-space: normal;
}
.figure-value {
  display: inline-block;
}
.figure-value + .figure-value {
  margin-left: 0.25em;
}
</style>
