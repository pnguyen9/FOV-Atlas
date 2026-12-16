<script setup lang="ts">
/**
 * Add a measure: a result from another tool, or a measure saved from FOV Atlas, checked step by
 * step, then sent to GitHub or kept in this tab to compare only.
 */
import { computed, provide, reactive, ref } from 'vue'
import { aroundValue } from '../i18n/sentences.ts'
import { useMessages } from '../i18n/useMessages.ts'
import { allSteps, emptyDraft, finishSteps, savedDraft, type MeasureDraft } from '../lib/measureDraft.ts'
import type { KeptSubmission } from '../lib/submission.ts'
import { withdrawCommand } from '../lib/issueForm.ts'
import SavedMeasureCard from './addMeasure/SavedMeasureCard.vue'
import StepWizard from './addMeasure/StepWizard.vue'
import { githubSignupUrl } from './externalSites.ts'
import { draftKey, startOverKey } from './addMeasure/draftContext.ts'

withDefaults(defineProps<{ readonly measure?: string | null }>(), { measure: null })

const words = useMessages().addMeasure.page
const account = aroundValue((command) => words.account({ command }))
const createAccount = aroundValue((link) => words.createAccount({ link }))

const draft = reactive(emptyDraft())

provide(draftKey, draft)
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
        <h1>{{ words.heading }}</h1>
        <p class="muted">
            {{ words.intro }}
        </p>
        <div class="note">
            {{ account.before }}<code>{{ withdrawCommand }}</code>{{ account.after }}
            {{ createAccount.before }}<a
                :href="githubSignupUrl"
                target="_blank"
                rel="noopener noreferrer"
            >{{ words.createAccountLink }}</a>{{ createAccount.after }}
            {{ words.noAccount }}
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
