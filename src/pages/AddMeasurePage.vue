<script setup lang="ts">
/**
 * Add a measure: a result from another tool, or a measure saved from FOV Atlas, checked step by
 * step, then sent to GitHub or kept in this tab to compare only.
 */
import { computed, provide, reactive, ref } from 'vue'
import { emptyDraft, finishSteps, savedDraft, steps, type MeasureDraft, type StepIndex } from '../lib/measureDraft.ts'
import type { KeptSubmission } from '../lib/submission.ts'
import SavedMeasureCard from './addMeasure/SavedMeasureCard.vue'
import StepWizard from './addMeasure/StepWizard.vue'
import { draftKey, startOverKey } from './addMeasure/draftContext.ts'

withDefaults(defineProps<{ readonly measure?: string | null }>(), { measure: null })

const draft = reactive(emptyDraft())
provide(draftKey, draft)
const allSteps = steps.map((_, stepIndex) => stepIndex as StepIndex)
const stepIndices = computed(() => (draft.saved === null ? allSteps : finishSteps))

/** Changed to start the steps afresh, on the furthest one the new draft reaches. */
const wizardKey = ref(0)
function startWith(next: MeasureDraft): void {
  Object.assign(draft, next)
  wizardKey.value += 1
}
const startOver = (): void => { startWith(emptyDraft()); }
provide(startOverKey, startOver)
const openSaved = (saved: KeptSubmission): void => { startWith(savedDraft(saved)); }
</script>

<template>
  <div>
    <h1>Add a measure</h1>
    <p class="muted">
      Measured with VR Headset Picker, WIMFOV or TestHMD, or saved a measure from FOV Atlas? Bring it here in a few
      steps, then send it to GitHub or compare only.
    </p>
    <div class="note">
      Sending a measure needs a free GitHub account: measures are published as GitHub issues, which is also how they
      are removed later, with a <code>/withdraw</code> comment on the issue.
      <a
        href="https://github.com/signup"
        target="_blank"
        rel="noopener noreferrer"
      >Create an account</a>
      before starting if you don't have one. No GitHub account? Choose “Compare only” at the last step: your measure
      shows next to the others until you leave or reload the page.
    </div>
    <SavedMeasureCard
      :from-link="measure"
      :opened="draft.saved"
      @open="openSaved"
      @start-over="startOver"
    />
    <StepWizard
      :key="wizardKey"
      :step-indices="stepIndices"
    />
  </div>
</template>
