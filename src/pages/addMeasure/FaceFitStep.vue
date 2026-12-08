<script setup lang="ts">
import FaceFitDrawing from '../../components/FaceFitDrawing.vue'
import { useMessages } from '../../i18n/useMessages.ts'
import { eyeDepths, noseBridges } from '../../lib/submission.ts'
import { useDraft } from './draftContext.ts'

const draft = useDraft()
const labels = useMessages().measureLabels
</script>

<template>
  <div>
    <h2>How does the headset sit on your face?</h2>
    <p class="muted">
      How close your eyes get to the lenses depends on your face. These two answers let others find measures from
      faces like their own. Look at yourself from the side.
    </p>
    <fieldset class="step-fieldset">
      <legend><h3>Eyes vs brow</h3></legend>
      <div class="option-grid">
        <label
          v-for="eyeDepth in eyeDepths"
          :key="eyeDepth"
          class="option-card centered"
          :class="{ selected: draft.eyeDepth === eyeDepth }"
        >
          <input
            v-model="draft.eyeDepth"
            type="radio"
            name="eye-depth"
            :value="eyeDepth"
          >
          <FaceFitDrawing
            feature="eye-depth"
            :value="eyeDepth"
          />
          <b>{{ labels.eyeDepths[eyeDepth] }}</b>
          <span class="small muted">{{ labels.eyeDepthHints[eyeDepth] }}</span>
        </label>
      </div>
    </fieldset>
    <fieldset class="step-fieldset">
      <legend><h3>Nose bridge</h3></legend>
      <div class="option-grid">
        <label
          v-for="noseBridge in noseBridges"
          :key="noseBridge"
          class="option-card centered"
          :class="{ selected: draft.noseBridge === noseBridge }"
        >
          <input
            v-model="draft.noseBridge"
            type="radio"
            name="nose-bridge"
            :value="noseBridge"
          >
          <FaceFitDrawing
            feature="nose-bridge"
            :value="noseBridge"
          />
          <b>{{ labels.noseBridges[noseBridge] }}</b>
          <span class="small muted">{{ labels.noseBridgeHints[noseBridge] }}</span>
        </label>
      </div>
    </fieldset>
  </div>
</template>
