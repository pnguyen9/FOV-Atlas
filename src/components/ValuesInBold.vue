<script setup lang="ts">
/** A message cut by `aroundValues`, its values in bold. */
import type { AroundValues } from '../i18n/sentences.ts'

defineProps<{ readonly message: AroundValues }>()
</script>

<template>
    <span><template
        v-for="(run, runIndex) in message.runs"
        :key="runIndex"
    >{{ run.before }}<b>{{ run.value }}</b></template>{{ message.after }}</span>
</template>
