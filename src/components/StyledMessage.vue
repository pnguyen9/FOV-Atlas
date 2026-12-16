<script setup lang="ts">
/** A message cut around its values, each value shown as its look says. */
import type { StyledMessage, ValueLook } from './styledMessage.ts'

const props = defineProps<StyledMessage>()

function lookOf(name: string): ValueLook {
    return props.looks.get(name) ?? {}
}
</script>

<template>
    <span><template
        v-for="(run, runIndex) in message.runs"
        :key="runIndex"
    >{{ run.before }}<component :is="lookOf(run.name).tag ?? 'span'"><a
        v-if="lookOf(run.name).link !== undefined"
        :href="lookOf(run.name).link?.href"
        :target="lookOf(run.name).link?.newTab === true ? '_blank' : undefined"
        :rel="lookOf(run.name).link?.newTab === true ? 'noopener noreferrer' : undefined"
    >{{ run.value }}</a><template v-else>{{ run.value }}</template></component></template>{{ message.after }}</span>
</template>
