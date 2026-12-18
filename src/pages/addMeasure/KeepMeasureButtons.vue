<script setup lang="ts">
/** The ways to keep a measure without publishing it: a link, its text, or a .json file (see `measureFile.ts`). */
import { useMessages } from '../../i18n/useMessages.ts'
import type { KeptSubmission } from '../../lib/submission.ts'
import { useKeepMeasure } from './useKeepMeasure.ts'

const { submission } = defineProps<{ submission: KeptSubmission }>()

const words = useMessages().addMeasure.keep
const { fileUrl, fileName, copyState, copy } = useKeepMeasure(() => submission)
</script>

<template>
    <div>
        <div class="keep-buttons">
            <button
                type="button"
                class="button ghost"
                @click="copy('link')"
            >
                {{ words.copyLink }}
            </button>
            <button
                type="button"
                class="button ghost"
                @click="copy('text')"
            >
                {{ words.copyText }}
            </button>
            <a
                class="button ghost"
                :href="fileUrl"
                :download="fileName"
            >{{ words.saveFile }}</a>
        </div>
        <p
            v-if="copyState.kind === 'copied'"
            class="small success"
            role="status"
        >
            {{ words.copied({ what: copyState.what }) }}
        </p>
        <template v-else-if="copyState.kind === 'manual'">
            <p
                class="small"
                role="status"
            >
                {{ words.copyRefused }}
            </p>
            <textarea
                class="manual-copy"
                readonly
                rows="4"
                :value="copyState.text"
            />
        </template>
    </div>
</template>

<style scoped>
.keep-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.manual-copy {
  margin-top: 4px;
}
</style>
