<script setup lang="ts">
/** How the radar draws its shapes: which eye, the mean, and the rendered outline when the tool has one. */
import SegmentedControl from '../SegmentedControl.vue'
import { useCompareState } from '../../state/compareState.ts'
import type { EyeChoice } from '../../lib/fovStats.ts'
import { angleOriginOf, measuresBothEyesAtOnce, readsOwnEdges, showsRenderedAverage, toolNameOf, type Tool } from '../../lib/submission.ts'

defineProps<{ readonly tool: Tool }>()

const compareState = useCompareState()

const eyeOptions: readonly { value: EyeChoice; label: string }[] = [
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
  { value: 'union', label: 'Union' },
  { value: 'overlap', label: 'Overlap' },
]
</script>

<template>
  <div class="control-group">
    <div class="field-label">
      Eye
    </div>
    <p
      v-if="measuresBothEyesAtOnce(tool)"
      class="small muted"
    >
      {{ toolNameOf(tool) }} measures both eyes together.
    </p>
    <SegmentedControl
      v-else
      v-model="compareState.radar.eye"
      label="Eye"
      :options="eyeOptions"
    />
    <p class="small muted hint">
      Union is what either eye sees, overlap what both eyes see at once.
    </p>
  </div>
  <div class="control-group">
    <label class="check">
      <input
        v-model="compareState.radar.showMean"
        class="show-mean"
        type="checkbox"
      >
      Mean
    </label>
    <p class="small muted hint">
      Adds a dash-dotted line through the mean angle in each direction, over the measures matching the filters.
    </p>
  </div>
  <div
    v-if="showsRenderedAverage(tool)"
    class="control-group"
  >
    <label class="check">
      <input
        v-model="compareState.radar.showRendered"
        class="show-rendered"
        type="checkbox"
      >
      Rendered field of view
    </label>
    <p class="small muted hint">
      Adds a dotted outline around each eye's picture: the rendered field of view, the most anyone can see with that
      headset. For a headset, it's the model's average from FOV Atlas measures{{
        angleOriginOf(tool) === 'picture' ? `, taken from the centre of each picture as ${toolNameOf(tool)} does` : ''
      }}.<template v-if="readsOwnEdges(tool)">
        For a single measure, it's what that measure's own headset drew.
      </template>
    </p>
  </div>
</template>

<style scoped>
.check {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
}
</style>
