<script setup lang="ts">
/** What a page listing measures says while the published index loads, or when it couldn't be loaded. */
import { useMessages } from '../i18n/useMessages.ts'
import type { Loaded } from '../lib/publishedFiles.ts'
import type { DataIndex } from '../lib/storeSchema.ts'

defineProps<{ readonly index: Loaded<DataIndex> | null }>()

const words = useMessages().dataIndex
</script>

<template>
  <p
    v-if="index === null"
    class="muted"
  >
    {{ words.loading }}
  </p>
  <p
    v-else-if="!index.ok"
    class="problem"
  >
    {{ words.failed }}
  </p>
</template>
