<script setup lang="ts">
/** A message cut around its values, each value shown as its look says. */
import type { StyledMessage } from './styledMessage.ts'

defineProps<StyledMessage>()
</script>

<template>
    <span><template
        v-for="(run, runIndex) in runs"
        :key="runIndex"
    >{{ run.before }}<component :is="run.look.tag ?? 'span'"><a
        v-if="run.look.link !== undefined"
        :href="run.look.link.href"
        :target="run.look.link.newTab ? '_blank' : undefined"
        :rel="run.look.link.newTab ? 'noopener noreferrer' : undefined"
    >{{ run.value }}</a><template v-else>{{ run.value }}</template></component></template>{{ after }}</span>
</template>
