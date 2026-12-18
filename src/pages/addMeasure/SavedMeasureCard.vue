<script setup lang="ts">
/**
 * Opens a measure saved from FOV Atlas (see `measureFile.ts`): from its link, which may have
 * opened the page, its pasted text, or its .json file. It is read in this browser only. While one
 * is open, the card names it and offers to start over.
 */
import { useMessages } from '../../i18n/useMessages.ts'
import { maximumMeasureTextLength } from '../../lib/measureFile.ts'
import type { KeptSubmission } from '../../lib/submission.ts'
import { savedMeasureProblem } from './savedMeasureWords.ts'
import { useSavedMeasure } from './useSavedMeasure.ts'

const props = defineProps<{
    /** The `measure` value of the address, when the page was opened from a saved measure's link. */
    readonly fromLink: string | null
    readonly opened: KeptSubmission | null
}>()
const emit = defineEmits<{ open: [saved: KeptSubmission]; startOver: [] }>()

const words = useMessages().addMeasure.saved
const { pasted, canOpenPasted, problem, openedText, openPasted, openFile } = useSavedMeasure({
    fromLink: () => props.fromLink,
    opened: () => props.opened,
    onOpen: (saved) => {
        emit('open', saved)
    },
})

async function onFileChange(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]

    input.value = ''
    await openFile(file)
}
</script>

<template>
    <section
        class="card saved-card"
        aria-labelledby="saved-heading"
    >
        <template v-if="opened !== null">
            <h2 id="saved-heading">
                {{ words.openedHeading }}
            </h2>
            <p class="small">
                {{ openedText }}
            </p>
            <button
                type="button"
                class="button ghost"
                @click="emit('startOver')"
            >
                {{ words.startOver }}
            </button>
        </template>
        <template v-else>
            <h2 id="saved-heading">
                {{ words.heading }}
            </h2>
            <p class="small muted">
                {{ words.hint }}
            </p>
            <label
                class="field-label"
                for="saved-input"
            >{{ words.input }}</label>
            <textarea
                id="saved-input"
                v-model="pasted"
                rows="2"
                :maxlength="maximumMeasureTextLength * 2"
                spellcheck="false"
            />
            <div class="saved-actions">
                <button
                    type="button"
                    class="button"
                    :disabled="!canOpenPasted"
                    @click="openPasted"
                >
                    {{ words.open }}
                </button>
                <label class="button ghost file-button">
                    {{ words.openFile }}
                    <input
                        type="file"
                        accept=".json,application/json"
                        @change="onFileChange"
                    >
                </label>
            </div>
        </template>
        <p
            v-if="problem !== null"
            class="problem small"
            role="alert"
        >
            {{ savedMeasureProblem(words, problem) }}
        </p>
    </section>
</template>

<style scoped>
.saved-card {
  margin-top: 16px;
}
.saved-card h2 {
  font-size: 17px;
  margin: 0 0 4px;
}
.saved-card p {
  margin: 0 0 10px;
}
.saved-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}
.file-button {
  position: relative;
}
.file-button input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
</style>
