<script setup lang="ts">
/**
 * How many of a tool's measures pass the soft filters, the matching count in bold, or a hint to
 * pick a tool while there is nothing to count.
 */
import { computed } from 'vue'
import { aroundValue } from '../i18n/sentences.ts'
import { useMessages } from '../i18n/useMessages.ts'
import type { FilterCounts } from '../lib/fovStats.ts'

const props = defineProps<{ readonly counts: FilterCounts | null }>()

const words = useMessages().filters

const cut = computed(() => {
    const counts = props.counts

    if (counts === null) return null
    const matching = words.matchingCount({ matching: counts.matching })

    return { ...aroundValue((value) => words.matchCount({ matching: value, total: counts.total, tool: counts.toolName })), matching }
})
</script>

<template>
    <p
        v-if="cut !== null"
        class="small match-count"
    >
        {{ cut.before }}<strong>{{ cut.matching }}</strong>{{ cut.after }}
    </p>
    <p
        v-else
        class="small muted"
    >
        {{ words.pickTool }}
    </p>
</template>
