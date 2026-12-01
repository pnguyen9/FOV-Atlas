<script setup lang="ts">
/** The GitHub issue a measure was sent in, as "#12". */
import { issueUrl } from '../../lib/issueForm.ts'

defineProps<{ readonly issue: number }>()
</script>

<template>
  <a
    :href="issueUrl(issue)"
    rel="noopener noreferrer"
    :title="`GitHub issue #${issue}`"
  >#{{ issue }}</a>
</template>
