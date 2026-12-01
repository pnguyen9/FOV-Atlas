<script setup lang="ts">
/** How the radar draws its shapes: which eye, the mean, and the rendered outline when the tool has one. */
import SegmentedControl from '../SegmentedControl.vue'
import { compareState } from '../../pages/compare/compareState.ts'
import type { EyeChoice } from '../../lib/fovStats.ts'
import { angleOriginOf, measuresBothEyesAtOnce, readsOwnEdges, showsRenderedAverage, toolNameOf, type Tool } from '../../lib/submission.ts'

defineProps<{ readonly tool: Tool }>()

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
      Union: what either eye sees. Overlap: what both eyes see at once.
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
      A dash-dotted line: the mean angle in each direction over the measures that match the filters.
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
      A dotted outline where headsets report they stop drawing each eye's picture: nobody sees past it. For a headset
      model, it's the average reported in its FOV Atlas measures{{
        angleOriginOf(tool) === 'picture' ? `, seen from the centre of each picture as ${toolNameOf(tool)} measures` : ''
      }}.<template v-if="readsOwnEdges(tool)">
        A single measure shows what its own headset reported.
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
