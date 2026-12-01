<script setup lang="ts">
/** The measuring tool's own page of a measure sent as a link (see `toolResultLinkOf`). */
import { toolNameOf, type Tool } from '../../lib/submission.ts'

defineProps<{ readonly href: string; readonly tool: Tool }>()
</script>

<template>
  <a
    class="tool-link"
    :href="href"
    rel="noopener noreferrer"
  >open in {{ toolNameOf(tool) }}</a>
</template>

<style scoped>
.tool-link {
  color: var(--muted);
}
</style>
