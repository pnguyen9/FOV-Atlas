<script setup lang="ts">
/**
 * A measure's cells under the attribute columns, in the order `attributeColumnIds` gives them: face
 * fit with its hint on hover, tuning, gaze and lens IPD. A list that shows the measurer's own tuning
 * details elsewhere leaves them out of the tuning cell.
 */
import { computed } from 'vue'
import { attributeColumnIds, type AttributeColumnId } from './attributeColumns.ts'
import { tuningOf } from '../../lib/storeSchema.ts'
import type { Submission } from '../../lib/submission.ts'
import { wordsFor } from '../../i18n/messages.ts'
import { useMessages } from '../../i18n/useMessages.ts'

const props = withDefaults(defineProps<{ readonly submission: Submission; readonly tuningDetails?: boolean }>(), { tuningDetails: true })

const messages = useMessages()
const labels = messages.measureLabels
const words = messages.measureList

interface AttributeCell {
    readonly id: AttributeColumnId
    readonly text: string
    readonly className?: string | undefined
    readonly hint?: string | undefined
    /** Free text shown below the cell's words. */
    readonly details?: string | undefined
}

function cellOf(id: AttributeColumnId, submission: Submission, tuningDetails: boolean): AttributeCell {
    const { face, gaze, ipd, tuning } = submission

    switch (id) {
        case 'eyeDepth':
            return { id, text: wordsFor(labels.eyeDepths, face.eyeDepth), className: 'text-cell', hint: wordsFor(labels.eyeDepthHints, face.eyeDepth) }
        case 'noseBridge':
            return { id, text: wordsFor(labels.noseBridges, face.noseBridge), className: 'text-cell', hint: wordsFor(labels.noseBridgeHints, face.noseBridge) }
        case 'tuning':
            return {
                id,
                text: wordsFor(labels.tunings, tuningOf(submission)),
                className: tuningDetails ? 'text-cell long-text' : 'text-cell',
                details: tuningDetails && tuning.details !== '' ? tuning.details : undefined,
            }
        case 'gaze':
            return { id, text: wordsFor(labels.gazes, gaze), className: 'text-cell' }
        case 'ipd':
            return { id, text: ipd === null ? '—' : words.ipd({ ipd }) }
    }
}

const cells = computed(() => attributeColumnIds.map((id) => cellOf(id, props.submission, props.tuningDetails)))
</script>

<template>
    <td
        v-for="cell in cells"
        :key="cell.id"
        :class="cell.className"
        :title="cell.hint"
    >
        {{ cell.text }}
        <span
            v-if="cell.details !== undefined"
            class="details small muted"
        >{{ cell.details }}</span>
    </td>
</template>

<style scoped>
.details {
  display: block;
}
</style>
