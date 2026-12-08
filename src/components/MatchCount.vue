<script setup lang="ts">
/** How many of a tool's measures pass the soft filters, the matching count in bold. */
import { computed } from 'vue'
import { aroundValue } from '../i18n/sentences.ts'
import { useMessages } from '../i18n/useMessages.ts'
import type { FilterCounts } from '../lib/fovStats.ts'

const props = defineProps<{ readonly counts: FilterCounts }>()

const words = useMessages().filters

const cut = computed(() => aroundValue((matching) => words.matchCount({ matching, total: props.counts.total, tool: props.counts.toolName })))
</script>

<template>
  <p class="small match-count">
    {{ cut.before }}<strong>{{ counts.matching }}</strong>{{ cut.after }}
  </p>
</template>
