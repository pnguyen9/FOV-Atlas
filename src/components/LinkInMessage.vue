<script setup lang="ts">
/** A message cut by `aroundValue` around a link, the link in place of the cut value. */
import type { AroundValue } from '../i18n/sentences.ts'

defineProps<{
    readonly message: AroundValue
    readonly href: string
    /** The link's own words. */
    readonly label: string
}>()
</script>

<template>
    {{ message.before }}<a :href="href">{{ label }}</a>{{ message.after }}
</template>
