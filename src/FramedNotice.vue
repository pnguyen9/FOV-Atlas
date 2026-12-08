<script setup lang="ts">
/** Mounted alone inside a frame, without the app root, so it reads the messages itself as the app root does. */
import { messages } from './i18n/generated/en.ts'
</script>

<template>
  <main>
    <h1>FOV Atlas</h1>
    <p>{{ messages.framedNotice.text }}</p>
  </main>
</template>
