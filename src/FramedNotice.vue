<script setup lang="ts">
/** Mounted alone inside a frame in place of the app root, with the same messages provided to it. */
import { useMessages } from './i18n/useMessages.ts'

const messages = useMessages()
</script>

<template>
    <main>
        <h1>FOV Atlas</h1>
        <p>{{ messages.framedNotice.text }}</p>
    </main>
</template>
