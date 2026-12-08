<script setup lang="ts">
import { aroundValue } from '../i18n/sentences.ts'
import { useMessages } from '../i18n/useMessages.ts'
import { routeHref } from '../lib/hashRoute.ts'

const words = useMessages().notFound
const text = aroundValue((link) => words.text({ link }))
</script>

<template>
  <div>
    <h1>{{ words.heading }}</h1>
    <p>{{ text.before }}<a :href="routeHref({ page: 'home' })">{{ words.homeLink }}</a>{{ text.after }}</p>
  </div>
</template>
