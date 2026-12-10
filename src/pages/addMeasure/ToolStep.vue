<script setup lang="ts">
import LinkInMessage from '../../components/LinkInMessage.vue'
import { aroundValue } from '../../i18n/sentences.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { routeHref } from '../../lib/hashRoute.ts'
import { importTools, type ImportTool } from '../../lib/measureDraft.ts'
import { toolNameOf } from '../../lib/submission.ts'
import { useDraft } from './draftContext.ts'

const draft = useDraft()

const words = useMessages().addMeasure.toolStep
const howTo = aroundValue((tools) => words.howTo({ tools }))
const measureHere = aroundValue((link) => words.measureHere({ link }))
const toolSites: Readonly<Record<ImportTool, string>> = {
    vrhp: 'https://vrheadsetpicker.com/',
    wimfov: 'https://boll.itch.io/wimfov',
    testhmd: 'https://knob2001.itch.io/testhmd',
}
/** Each tool, the first alone and each other preceded by the separator that lists them. */
const listedTools = importTools.map((tool, toolIndex) => ({ tool, separator: toolIndex === 0 ? '' : words.toolSeparator }))
</script>

<template>
    <fieldset class="step-fieldset">
        <legend><h2>{{ words.heading }}</h2></legend>
        <p class="muted">
            {{ words.intro }}
        </p>
        <div class="option-grid">
            <label
                v-for="tool in importTools"
                :key="tool"
                class="option-card"
                :class="{ selected: draft.tool === tool }"
            >
                <input
                    v-model="draft.tool"
                    type="radio"
                    name="tool"
                    :value="tool"
                >
                <b>{{ toolNameOf(tool) }}</b>
                <span class="small muted">{{ words.descriptions[tool] }}</span>
            </label>
        </div>
        <p class="small muted">
            {{ howTo.before }}<template
                v-for="listed in listedTools"
                :key="listed.tool"
            >
                {{ listed.separator }}<a
                    :href="toolSites[listed.tool]"
                    target="_blank"
                    rel="noopener noreferrer"
                >{{ toolNameOf(listed.tool) }}</a>
            </template>{{ howTo.after }}
            <LinkInMessage
                :message="measureHere"
                :href="routeHref({ page: 'measure' })"
                :label="words.measureHereLink"
            />
        </p>
    </fieldset>
</template>
