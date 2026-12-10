<script setup lang="ts">
import { computed } from 'vue'
import { useMessages } from '../../i18n/useMessages.ts'
import { setupProblems } from '../../lib/measureDraft.ts'
import { gazes, textLimits } from '../../lib/submission.ts'
import { useDraft } from './draftContext.ts'
import { setupProblemsWords } from './draftProblemWords.ts'

const draft = useDraft()
const messages = useMessages()
const words = messages.addMeasure.setupStep
const attributes = messages.measureLabels.attributes
/** The same in every language: the form reads a decimal point. */
const ipdExample = '63.5'
const problems = computed(() => setupProblemsWords(messages.addMeasure, setupProblems(draft)))
</script>

<template>
    <div>
        <h2>{{ words.heading }}</h2>
        <fieldset class="step-fieldset">
            <legend class="field-label">
                {{ attributes.tuning }}
            </legend>
            <p class="small muted">
                {{ words.tuningHint }}
            </p>
            <div class="choice-row">
                <label><input
                    v-model="draft.physicallyModded"
                    type="checkbox"
                > {{ attributes.physicallyModded }}</label>
                <label><input
                    v-model="draft.driverTuned"
                    type="checkbox"
                > {{ attributes.driverTuned }}</label>
            </div>
        </fieldset>
        <label class="field">
            <span class="field-label">{{ words.tuningDetails }}</span>
            <input
                v-model="draft.tuningDetails"
                type="text"
                :maxlength="textLimits.tuningDetails"
                autocomplete="off"
                :placeholder="words.tuningDetailsExample"
            >
        </label>
        <p
            v-if="problems.tuningDetails"
            class="problem"
            role="status"
        >
            {{ problems.tuningDetails }}
        </p>

        <fieldset class="step-fieldset">
            <legend class="field-label">
                {{ words.gaze }}
            </legend>
            <div class="choice-row">
                <label
                    v-for="gaze in gazes"
                    :key="gaze"
                >
                    <input
                        v-model="draft.gaze"
                        type="radio"
                        name="gaze"
                        :value="gaze"
                    > {{ words.gazes[gaze] }}
                </label>
            </div>
        </fieldset>

        <label class="field">
            <span class="field-label">{{ words.ipd }}</span>
            <input
                v-model="draft.ipd"
                type="text"
                inputmode="decimal"
                autocomplete="off"
                :placeholder="ipdExample"
                class="short"
            >
        </label>
        <p
            v-if="problems.ipd"
            class="problem"
            role="status"
        >
            {{ problems.ipd }}
        </p>

        <label class="field">
            <span class="field-label">{{ words.facialInterface }}</span>
            <input
                v-model="draft.facialInterface"
                type="text"
                :maxlength="textLimits.facialInterface"
                autocomplete="off"
                :placeholder="words.facialInterfaceExample"
            >
        </label>
        <p
            v-if="problems.facialInterface"
            class="problem"
            role="status"
        >
            {{ problems.facialInterface }}
        </p>

        <label class="field">
            <span class="field-label">{{ words.note }}</span>
            <textarea
                v-model="draft.note"
                rows="3"
                :maxlength="textLimits.note"
            />
        </label>
        <p
            v-if="problems.note"
            class="problem"
            role="status"
        >
            {{ problems.note }}
        </p>
    </div>
</template>
