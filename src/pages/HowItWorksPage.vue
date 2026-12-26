<script setup lang="ts">
import { onMounted, useTemplateRef, watch } from 'vue'
import FaceFitDrawing from '../components/FaceFitDrawing.vue'
import StyledMessage from '../components/StyledMessage.vue'
import { useMessages } from '../i18n/useMessages.ts'
import type { MethodSection } from '../lib/hashRoute.ts'
import { eyeDepths } from '../lib/submission.ts'
import { howItWorksWords } from './howItWorks/howItWorksWords.ts'

const props = withDefaults(defineProps<{ readonly section?: MethodSection | null }>(), { section: null })
const messages = useMessages()
const words = messages.howItWorks
const styled = howItWorksWords(words)
/** The face-fit answers' words, shared with the form and the filters. */
const labels = messages.measureLabels
const sections = { credits: useTemplateRef<HTMLElement>('credits'), highest: useTemplateRef<HTMLElement>('highest') }

// The fragment holds the route, so a link to a section is scrolled to here.
function scrollToSection(): void {
    if (props.section !== null) sections[props.section].value?.scrollIntoView()
}
onMounted(scrollToSection)
watch(() => props.section, scrollToSection, { flush: 'post' })
</script>

<template>
    <article class="prose">
        <h1>{{ words.heading }}</h1>

        <h2>{{ words.why.heading }}</h2>
        <p>
            {{ words.why.intro }}
        </p>
        <ul>
            <li>
                <StyledMessage v-bind="styled.why.ceiling" />
            </li>
            <li>
                <StyledMessage v-bind="styled.why.tools" />
            </li>
            <li>
                <StyledMessage v-bind="styled.why.faces" />
            </li>
        </ul>
        <p>
            {{ words.why.outro }}
        </p>

        <h2>{{ words.measured.heading }}</h2>
        <p>
            {{ words.measured.what }}
        </p>
        <p>
            {{ words.measured.angles }}
        </p>
        <p ref="highest">
            {{ words.measured.highest }}
        </p>

        <h2>{{ words.oneTool.heading }}</h2>
        <p>
            {{ words.oneTool.shoeSizes }}
        </p>
        <p>
            {{ words.oneTool.edgeIntro }}
        </p>
        <ul>
            <li
                v-for="(message, tool) in styled.oneTool"
                :key="tool"
            >
                <StyledMessage v-bind="message" />
            </li>
        </ul>
        <p>
            <StyledMessage v-bind="styled.oneToolWhy" />
        </p>

        <h2>{{ words.gaze.heading }}</h2>
        <p>
            {{ words.gaze.text }}
        </p>

        <h2>{{ words.background.heading }}</h2>
        <p>
            {{ words.background.text }}
        </p>

        <h2>{{ words.numbers.heading }}</h2>
        <ul>
            <li
                v-for="(message, figure) in styled.numbers"
                :key="figure"
            >
                <StyledMessage v-bind="message" />
            </li>
        </ul>

        <h2>{{ words.rendered.heading }}</h2>
        <p>
            {{ words.rendered.what }}
        </p>
        <ul>
            <li
                v-for="(message, tool) in styled.rendered"
                :key="tool"
            >
                <StyledMessage v-bind="message" />
            </li>
        </ul>
        <p>
            {{ words.rendered.average }}
        </p>

        <h2>{{ words.tuning.heading }}</h2>
        <p>
            {{ words.tuning.text }}
        </p>

        <h2>{{ words.face.heading }}</h2>
        <p>
            {{ words.face.text }}
        </p>
        <ul class="face-fit">
            <li
                v-for="eyeDepth in eyeDepths"
                :key="eyeDepth"
            >
                <FaceFitDrawing
                    feature="eye-depth"
                    :value="eyeDepth"
                />
                <b>{{ labels.eyeDepths[eyeDepth] }}</b>
                <span class="small muted">{{ labels.eyeDepthHints[eyeDepth] }}</span>
            </li>
        </ul>

        <h2>{{ words.publishing.heading }}</h2>
        <p>
            <StyledMessage v-bind="styled.publishingAccount" />
        </p>
        <p>
            {{ words.publishing.noAccount }}
        </p>

        <section
            ref="credits"
            aria-labelledby="credits-heading"
        >
            <h2 id="credits-heading">
                {{ words.credits.heading }}
            </h2>
            <p>{{ words.credits.intro }}</p>
            <ul>
                <li>
                    <StyledMessage v-bind="styled.credits.vrhp" />
                </li>
                <li>
                    <StyledMessage v-bind="styled.credits.wimfov" />
                </li>
                <li>{{ words.credits.whatYouSee }}</li>
                <li>
                    <StyledMessage v-bind="styled.credits.cockpit" />
                </li>
                <li>
                    <StyledMessage v-bind="styled.credits.car" />
                </li>
                <li>{{ words.credits.names }}</li>
                <li>
                    <StyledMessage v-bind="styled.credits.hmdq" />
                </li>
            </ul>
        </section>
    </article>
</template>

<style scoped>
.face-fit {
  list-style: none;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
  max-width: 72ch;
}
.face-fit li {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 10px;
  background: var(--surface);
}
</style>
