<script setup lang="ts">
import StyledMessage from '../components/StyledMessage.vue'
import { useMessages } from '../i18n/useMessages.ts'
import { howToolsMeasureWords } from './howItWorks/howToolsMeasureWords.ts'

const words = useMessages().howToolsMeasure
const styled = howToolsMeasureWords(words)
</script>

<template>
    <article class="prose">
        <h1>{{ words.heading }}</h1>
        <p>
            {{ words.intro }}
        </p>

        <h2>{{ words.tools.heading }}</h2>
        <section
            v-for="(paragraphs, tool) in styled.tools"
            :key="tool"
            class="tool"
        >
            <p
                v-for="(paragraph, paragraphIndex) in paragraphs"
                :key="paragraphIndex"
            >
                <StyledMessage v-bind="paragraph" />
            </p>
        </section>

        <h2>{{ words.why.heading }}</h2>
        <ul>
            <li
                v-for="(message, reason) in styled.why"
                :key="reason"
            >
                <StyledMessage v-bind="message" />
            </li>
        </ul>

        <h2>{{ words.choose.heading }}</h2>
        <p>
            {{ words.choose.uses }}
        </p>
        <p>
            {{ words.choose.compare }}
        </p>

        <h2>{{ words.coverage.heading }}</h2>
        <p>
            <StyledMessage v-bind="styled.coverage" />
        </p>
        <p>
            {{ words.coverage.share }}
        </p>

        <h2>{{ words.read.heading }}</h2>
        <p>
            {{ words.read.intro }}
        </p>
        <ul>
            <li
                v-for="(message, tool) in styled.read"
                :key="tool"
            >
                <StyledMessage v-bind="message" />
            </li>
        </ul>
        <p>
            {{ words.read.unconfirmed }}
        </p>
    </article>
</template>

<style scoped>
.tool + .tool {
  margin-top: 1.5em;
}
</style>
