<script setup lang="ts">
import { computed } from 'vue'
import { brands, modelsOf, otherHeadset } from '../../lib/headsets.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { headsetNameProblem } from '../../lib/measureDraft.ts'
import { textLimits } from '../../lib/submission.ts'
import { useDraft } from './draftContext.ts'
import { headsetNameProblemWords } from './draftProblemWords.ts'

const draft = useDraft()
const messages = useMessages()
const words = messages.addMeasure.headsetStep

const models = computed(() => (draft.brand === '' || draft.brand === otherHeadset ? [] : modelsOf(draft.brand)))
const message = computed(() => headsetNameProblemWords(messages.addMeasure, headsetNameProblem(draft)))
const prefilled = computed(() => draft.tool === 'vrhp' && draft.prefilledFrom !== '' && draft.headset !== '')

function selectBrand(brand: string): void {
    draft.brand = brand
    draft.otherHeadsetName = ''

    if (brand === otherHeadset) {
        draft.headset = otherHeadset
        return
    }
    // A brand with a single model needs no second choice.
    const brandModels = modelsOf(brand)

    draft.headset = brandModels.length === 1 ? (brandModels[0]?.id ?? '') : ''
}

function onBrandChange(event: Event): void {
    selectBrand((event.target as HTMLSelectElement).value)
}
</script>

<template>
    <div>
        <h2>{{ words.heading }}</h2>
        <p class="muted">
            {{ words.intro }}
        </p>
        <p
            v-if="prefilled"
            class="small success"
        >
            {{ words.prefilled }}
        </p>
        <div class="inline-fields">
            <label class="field">
                <span class="field-label">{{ words.brand }}</span>
                <select
                    :value="draft.brand"
                    @change="onBrandChange"
                >
                    <option
                        value=""
                        disabled
                    >{{ words.chooseBrand }}</option>
                    <option
                        v-for="brand in brands"
                        :key="brand"
                        :value="brand"
                    >{{ brand }}</option>
                    <option :value="otherHeadset">{{ words.otherBrand }}</option>
                </select>
            </label>
            <label
                v-if="models.length > 0"
                class="field"
            >
                <span class="field-label">{{ words.model }}</span>
                <select v-model="draft.headset">
                    <option
                        value=""
                        disabled
                    >{{ words.chooseModel }}</option>
                    <option
                        v-for="model in models"
                        :key="model.id"
                        :value="model.id"
                    >{{ model.name }}</option>
                </select>
            </label>
        </div>
        <template v-if="draft.brand === otherHeadset">
            <label class="field">
                <span class="field-label">{{ words.otherName }}</span>
                <input
                    v-model="draft.otherHeadsetName"
                    type="text"
                    :maxlength="textLimits.otherHeadsetName"
                    autocomplete="off"
                    :placeholder="words.otherNameExample"
                >
            </label>
            <p class="small muted">
                {{ words.otherNameHint }}
            </p>
        </template>
        <p
            v-if="message !== null"
            class="problem"
            role="status"
        >
            {{ message }}
        </p>
    </div>
</template>
