<script setup lang="ts">
/** The button ticking the highest measure alone in a measure list, saying what the highest is for the tool. */
import { useMessages } from '../../i18n/useMessages.ts'
import { highestBasisOf, highestKindOf } from '../../lib/measureRanking.ts'
import type { Tool } from '../../lib/submission.ts'

defineProps<{ readonly tool: Tool; readonly disabled: boolean }>()
const emit = defineEmits<{ tick: [] }>()
const words = useMessages().measureList.highest
</script>

<template>
    <div class="control-group">
        <button
            type="button"
            class="button ghost"
            :disabled="disabled"
            @click="emit('tick')"
        >
            {{ words.button }}
        </button>
        <p class="small muted hint">
            {{ words.hint({ kind: highestKindOf(tool), basis: highestBasisOf(tool) }) }}
        </p>
    </div>
</template>
