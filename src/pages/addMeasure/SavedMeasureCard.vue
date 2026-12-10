<script setup lang="ts">
/**
 * Opens a measure saved from FOV Atlas (see `measureFile.ts`): from its link, which may have
 * opened the page, its pasted text, or its .json file. It is read in this browser only. While one
 * is open, the card names it and offers to start over.
 */
import { computed, ref, watch } from 'vue'
import { useMessages } from '../../i18n/useMessages.ts'
import { savedMeasureProblem, type SavedMeasureError } from './savedMeasureWords.ts'
import { maximumMeasureTextLength, parseMeasureInput, parseMeasureParameter, type MeasureFileResult } from '../../lib/measureFile.ts'
import { headsetName } from '../../components/headsetName.ts'
import { toolNameOf, type KeptSubmission } from '../../lib/submission.ts'

const props = defineProps<{
    /** The `measure` value of the address, when the page was opened from a saved measure's link. */
    readonly fromLink: string | null
    readonly opened: KeptSubmission | null
}>()
const emit = defineEmits<{ open: [saved: KeptSubmission]; startOver: [] }>()

const words = useMessages().addMeasure.saved
/** Names the measure open in the form: its tool, and its headset when it has one. */
const openedText = computed(() => {
    const opened = props.opened

    if (opened === null) return ''
    const tool = toolNameOf(opened.tool)

    return opened.headset === '' ? words.opened({ tool }) : words.openedOnHeadset({ tool, headset: headsetName(opened) })
})

const pasted = ref('')
const problem = ref<SavedMeasureError | null>(null)

function open(result: MeasureFileResult): void {
    if (result.ok) {
        problem.value = null
        pasted.value = ''
        emit('open', result.submission)
    } else {
        problem.value = result.error
    }
}

/** The link last opened, so coming back to the page keeps the form as it was left. */
let openedLink: string | null = null

watch(
    () => props.fromLink,
    (measure) => {
        if (measure === null || measure === openedLink) return
        openedLink = measure
        open(parseMeasureParameter(measure))
    },
    { immediate: true },
)

async function openFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]

    input.value = ''

    if (file === undefined) return

    // A file of any size can be picked; reading only small ones keeps a huge one from stalling the page.
    if (file.size > maximumMeasureTextLength) {
        problem.value = 'file-too-large'
        return
    }

    try {
        open(parseMeasureInput(await file.text()))
    } catch {
        problem.value = 'file-unreadable'
    }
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
                    :disabled="pasted.trim() === ''"
                    @click="open(parseMeasureInput(pasted))"
                >
                    {{ words.open }}
                </button>
                <label class="button ghost file-button">
                    {{ words.openFile }}
                    <input
                        type="file"
                        accept=".json,application/json"
                        @change="openFile"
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
