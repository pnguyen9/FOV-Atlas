<script setup lang="ts">
import LinkInMessage from '../components/LinkInMessage.vue'
import { aroundValue } from '../i18n/sentences.ts'
import { useMessages } from '../i18n/useMessages.ts'
import { routeHref } from '../lib/hashRoute.ts'

const words = useMessages().notFound
const text = aroundValue((link) => words.text({ link }))
</script>

<template>
    <div>
        <h1>{{ words.heading }}</h1>
        <p>
            <LinkInMessage
                :message="text"
                :href="routeHref({ page: 'home' })"
                :label="words.homeLink"
            />
        </p>
    </div>
</template>
