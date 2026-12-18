<script setup lang="ts">
/**
 * How many of a tool's measures pass the soft filters, the matching count in bold, or a hint to
 * pick a tool while there is nothing to count.
 */
import { computed } from 'vue'
import { useMessages } from '../i18n/useMessages.ts'
import type { FilterCounts } from '../lib/fovStats.ts'
import StyledMessage from './StyledMessage.vue'
import { bold, styledMessage } from './styledMessage.ts'

const props = defineProps<{ readonly counts: FilterCounts | null }>()

const messages = useMessages()
const words = messages.filters

const styled = computed(() => {
    const counts = props.counts

    if (counts === null) return null
    return styledMessage(
        ({ matching }) => words.matchCount({ matching, total: counts.total, tool: counts.toolName }),
        { matching: bold(messages.formatCount(counts.matching)) },
    )
})
</script>

<template>
    <p
        v-if="styled !== null"
        class="small match-count"
    >
        <StyledMessage v-bind="styled" />
    </p>
    <p
        v-else
        class="small muted"
    >
        {{ words.pickTool }}
    </p>
</template>
