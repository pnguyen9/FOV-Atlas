<script setup lang="ts">
/** What a page listing measures says while its published measures load, or when they couldn't be loaded. */
import { useMessages } from '../i18n/useMessages.ts'
import type { Loaded } from '../lib/publishedFiles.ts'

/** Null while loading. */
defineProps<{ readonly loaded: Loaded<unknown> | null }>()

const words = useMessages().dataIndex
</script>

<template>
    <p
        v-if="loaded === null"
        class="muted"
    >
        {{ words.loading }}
    </p>
    <p
        v-else-if="!loaded.ok"
        class="problem"
    >
        {{ words.failed }}
    </p>
</template>
