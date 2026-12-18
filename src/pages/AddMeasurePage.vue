<script setup lang="ts">
/**
 * Add a measure: a result from another tool, or a measure saved from FOV Atlas, checked step by
 * step, then sent to GitHub or kept in this tab to compare only.
 */
import { provide } from 'vue'
import StyledMessage from '../components/StyledMessage.vue'
import { link, styledMessage } from '../components/styledMessage.ts'
import { aroundValue } from '../i18n/sentences.ts'
import { useMessages } from '../i18n/useMessages.ts'
import { withdrawCommand } from '../lib/issueForm.ts'
import SavedMeasureCard from './addMeasure/SavedMeasureCard.vue'
import StepWizard from './addMeasure/StepWizard.vue'
import { githubSignupUrl } from './externalSites.ts'
import { draftKey, startOverKey } from './addMeasure/draftContext.ts'
import { useAddMeasureFlow } from './addMeasure/useAddMeasureFlow.ts'

withDefaults(defineProps<{ readonly measure?: string | null }>(), { measure: null })

const words = useMessages().addMeasure.page
const account = aroundValue((command) => words.account({ command }))
const createAccount = styledMessage(words.createAccount, { link: { words: words.createAccountLink, look: link(githubSignupUrl) } })
const { draft, stepIndices, wizardKey, startOver, openSaved } = useAddMeasureFlow()

provide(draftKey, draft)
provide(startOverKey, startOver)
</script>

<template>
    <div>
        <h1>{{ words.heading }}</h1>
        <p class="muted">
            {{ words.intro }}
        </p>
        <div class="note">
            {{ account.before }}<code>{{ withdrawCommand }}</code>{{ account.after }}
            <StyledMessage v-bind="createAccount" />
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
