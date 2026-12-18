<script setup lang="ts">
/** A measure's cells under the attribute columns, as `attributeCellsOf` gives them. */
import { computed } from 'vue'
import { attributeCellsOf } from './attributeColumns.ts'
import type { Submission } from '../../lib/submission.ts'
import { useMessages } from '../../i18n/useMessages.ts'

const props = withDefaults(defineProps<{ readonly submission: Submission; readonly tuningDetails?: boolean }>(), { tuningDetails: true })

const messages = useMessages()

const cells = computed(() => attributeCellsOf(props.submission, messages, props.tuningDetails))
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
