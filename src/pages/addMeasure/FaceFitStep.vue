<script setup lang="ts">
import FaceFitDrawing from '../../components/FaceFitDrawing.vue'
import { useMessages } from '../../i18n/useMessages.ts'
import { eyeDepths, noseBridges } from '../../lib/submission.ts'
import { useDraft } from './draftContext.ts'

const draft = useDraft()
const messages = useMessages()
const words = messages.addMeasure.faceFitStep
const labels = messages.measureLabels
</script>

<template>
    <div>
        <h2>{{ words.heading }}</h2>
        <p class="muted">
            {{ words.intro }}
        </p>
        <fieldset class="step-fieldset">
            <legend><h3>{{ labels.attributes.eyeDepth }}</h3></legend>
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
            <legend><h3>{{ labels.attributes.noseBridge }}</h3></legend>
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
