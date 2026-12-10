<script setup lang="ts">
/** A measure's cell under the rendered column (`renderedColumnOf`): where its rendered field of view came from, and its corner mask. */
import { cornerMaskReportOf } from '../../lib/ceiling.ts'
import type { Submission } from '../../lib/submission.ts'
import { useMessages } from '../../i18n/useMessages.ts'

defineProps<{ readonly submission: Submission }>()

const words = useMessages().ceiling
</script>

<template>
    <td class="text-cell">
        {{ words.source[submission.ceiling.source] }}<span class="tag">{{ words.cornerMask[cornerMaskReportOf(submission)] }}</span>
    </td>
</template>
