<script setup lang="ts">
/** A message cut by `aroundValue` around a link, the link in place of the cut value. */
import { computed } from 'vue'
import type { AroundValue } from '../i18n/sentences.ts'
import StyledMessage from './StyledMessage.vue'
import type { StyledMessage as StyledMessageProps } from './styledMessage.ts'

const props = defineProps<{
    readonly message: AroundValue
    readonly href: string
    /** The link's own words. */
    readonly label: string
}>()

const styled = computed<StyledMessageProps>(() => ({
    runs: [{ before: props.message.before, value: props.label, look: { link: { href: props.href, newTab: false } } }],
    after: props.message.after,
}))
</script>

<template>
    <StyledMessage v-bind="styled" />
</template>
