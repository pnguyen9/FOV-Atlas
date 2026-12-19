<script setup lang="ts">
/** How the radar draws its shapes: which eye, the mean, and the rendered outlines the tool has. */
import { computed } from 'vue'
import SegmentedControl from '../SegmentedControl.vue'
import { wordsFor } from '../../i18n/messages.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { useCompareState } from '../../state/compareState.ts'
import type { EyeChoice } from '../../lib/fovStats.ts'
import { angleOriginOf, measuresBothEyesAtOnce, readsOwnEdges, showsRenderedAverage, toolNameOf, type Tool } from '../../lib/submission.ts'

const props = defineProps<{ readonly tool: Tool }>()

const compareState = useCompareState()
const words = useMessages().radar

const eyeChoices: readonly EyeChoice[] = ['left', 'right', 'union', 'overlap']
const eyeOptions = eyeChoices.map((value) => ({ value, label: wordsFor(words.eyeChoices, value) }))
const renderedAverageHint = computed(() =>
    words.renderedAverageHint({ origin: angleOriginOf(props.tool), tool: toolNameOf(props.tool), ownEdges: readsOwnEdges(props.tool) ? 'yes' : 'no' }),)
</script>

<template>
    <div class="control-group">
        <div class="field-label">
            {{ words.eye }}
        </div>
        <p
            v-if="measuresBothEyesAtOnce(tool)"
            class="small muted"
        >
            {{ words.bothEyesTogether({ tool: toolNameOf(tool) }) }}
        </p>
        <SegmentedControl
            v-else
            v-model="compareState.radar.eye"
            :label="words.eye"
            :options="eyeOptions"
        />
        <p class="small muted hint">
            {{ words.eyeHint }}
        </p>
    </div>
    <div class="control-group">
        <label class="check">
            <input
                v-model="compareState.radar.showMean"
                class="show-mean"
                type="checkbox"
            >
            {{ words.mean }}
        </label>
        <p class="small muted hint">
            {{ words.meanHint }}
        </p>
    </div>
    <div
        v-if="showsRenderedAverage(tool)"
        class="control-group"
    >
        <label class="check">
            <input
                v-model="compareState.radar.showRenderedAverage"
                class="show-rendered-average"
                type="checkbox"
            >
            {{ words.renderedAverage }}
        </label>
        <p class="small muted hint">
            {{ renderedAverageHint }}
        </p>
    </div>
    <div
        v-if="readsOwnEdges(tool)"
        class="control-group"
    >
        <label class="check">
            <input
                v-model="compareState.radar.showRenderedOwn"
                class="show-rendered-own"
                type="checkbox"
            >
            {{ words.renderedOwn }}
        </label>
        <p class="small muted hint">
            {{ words.renderedOwnHint }}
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
