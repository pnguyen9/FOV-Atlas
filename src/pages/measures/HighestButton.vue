<script setup lang="ts">
/** The button ticking the highest measure alone in a measure list, saying what the highest is for the tool. */
import { highestBasis, highestMeasureWords } from '../../components/radar/radarSeries.ts'
import type { Tool } from '../../lib/submission.ts'

defineProps<{ readonly tool: Tool; readonly disabled: boolean }>()
const emit = defineEmits<{ tick: [] }>()
</script>

<template>
  <div class="control-group">
    <button
      type="button"
      class="button ghost"
      :disabled="disabled"
      @click="emit('tick')"
    >
      Highest
    </button>
    <p class="small muted hint">
      Ticks only the {{ highestMeasureWords(tool) }}, judged by {{ highestBasis(tool) }}.
    </p>
  </div>
</template>
