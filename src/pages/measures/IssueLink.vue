<script setup lang="ts">
/** The GitHub issue a measure was sent in, as "#12". */
import { issueUrl } from '../../lib/issueForm.ts'
import { useMessages } from '../../i18n/useMessages.ts'

defineProps<{ readonly issue: number }>()

const words = useMessages().measureList
</script>

<template>
    <a
        :href="issueUrl(issue)"
        rel="noopener noreferrer"
        :title="words.issueTitle({ issue })"
    >{{ words.issue({ issue }) }}</a>
</template>
