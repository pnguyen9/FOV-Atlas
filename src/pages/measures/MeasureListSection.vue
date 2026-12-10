<script setup lang="ts">
/** A headset's measure list with its tick boxes, what to say when it is empty or failed, and the button for older pages. */
import SubmissionList from './SubmissionList.vue'
import { isLoading, loadOlder, type MeasureList } from './measureList.ts'
import type { Tool } from '../../lib/submission.ts'
import type { ListedEntry } from '../../lib/storeSchema.ts'
import { useMessages } from '../../i18n/useMessages.ts'

defineProps<{
    readonly tool: Tool
    readonly list: MeasureList
    /** The loaded measures the filters let through. */
    readonly entries: readonly ListedEntry[]
    /** The colour slot of each ticked measure, by issue. */
    readonly slots: ReadonlyMap<number, number>
    readonly full: boolean
}>()
const emit = defineEmits<{ toggle: [issue: number] }>()

const words = useMessages().measureList
</script>

<template>
    <SubmissionList
        v-if="entries.length > 0"
        :tool="tool"
        :entries="entries"
        :slots="slots"
        :full="full"
        @toggle="(issue) => emit('toggle', issue)"
    />
    <p
        v-else-if="!isLoading(list) && !list.failed"
        class="muted"
    >
        {{ words.noMatch }}
    </p>
    <p
        v-if="list.failed"
        class="problem"
    >
        {{ words.failed }}
    </p>
    <button
        v-if="list.nextPage >= 0"
        type="button"
        class="button ghost load-older"
        :disabled="isLoading(list)"
        @click="loadOlder(list)"
    >
        {{ list.failed ? words.retry : words.older }}
    </button>
</template>

<style scoped>
.load-older {
  margin-top: 12px;
}
</style>
