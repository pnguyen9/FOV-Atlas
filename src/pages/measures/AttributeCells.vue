<script setup lang="ts">
/**
 * A measure's cells under the attribute columns (`attributeColumnsOf`): face fit with its hint on
 * hover, tuning, gaze and lens IPD. A list that shows the measurer's own tuning details elsewhere
 * leaves them out of the tuning cell.
 */
import { tuningOf } from '../../lib/storeSchema.ts'
import type { Submission } from '../../lib/submission.ts'
import { useMessages } from '../../i18n/useMessages.ts'

withDefaults(defineProps<{ readonly submission: Submission; readonly tuningDetails?: boolean }>(), { tuningDetails: true })

const messages = useMessages()
const labels = messages.measureLabels
const words = messages.measureList
</script>

<template>
  <td
    class="text-cell"
    :title="labels.eyeDepthHints[submission.face.eyeDepth]"
  >
    {{ labels.eyeDepths[submission.face.eyeDepth] }}
  </td>
  <td
    class="text-cell"
    :title="labels.noseBridgeHints[submission.face.noseBridge]"
  >
    {{ labels.noseBridges[submission.face.noseBridge] }}
  </td>
  <td
    class="text-cell"
    :class="{ 'long-text': tuningDetails }"
  >
    {{ labels.tunings[tuningOf(submission)] }}
    <span
      v-if="tuningDetails && submission.tuning.details"
      class="details small muted"
    >{{ submission.tuning.details }}</span>
  </td>
  <td class="text-cell">
    {{ labels.gazes[submission.gaze] }}
  </td>
  <td>{{ submission.ipd === null ? '—' : words.ipd({ ipd: submission.ipd }) }}</td>
</template>

<style scoped>
/* Tuning details are free text people write to tell their measures apart, so they are shown whole. */
.long-text {
  min-width: 11em;
}
.details {
  display: block;
}
</style>
