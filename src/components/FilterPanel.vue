<script setup lang="ts">
/**
 * The soft filters: any ticked choice within a group, and every group. "Any" clears its group, and
 * ticking every choice of a group means the same as "Any". Each page binds the filters it keeps and
 * may put a match count in the default slot, above the reset button.
 */
import { wordsFor } from '../i18n/messages.ts'
import { useMessages } from '../i18n/useMessages.ts'
import { filtersActive, noFilters, toggledChoice, type FilterChoices } from '../lib/fovStats.ts'
import { tunings } from '../lib/storeSchema.ts'
import { eyeDepths, gazes, noseBridges, recordedBackgrounds } from '../lib/submission.ts'

const filters = defineModel<FilterChoices>('filters', { required: true })

const messages = useMessages()
const words = messages.filters
const labels = messages.measureLabels

interface Group {
    readonly key: keyof FilterChoices
    readonly label: string
    readonly options: readonly { readonly value: string; readonly label: string; readonly hint?: string }[]
}

const groups: readonly Group[] = [
    {
        key: 'eyeDepth',
        label: labels.attributes.eyeDepth,
        options: eyeDepths.map((eyeDepth) => ({
            value: eyeDepth,
            label: wordsFor(labels.eyeDepths, eyeDepth),
            hint: wordsFor(labels.eyeDepthHints, eyeDepth),
        })),
    },
    {
        key: 'noseBridge',
        label: labels.attributes.noseBridge,
        options: noseBridges.map((noseBridge) => ({
            value: noseBridge,
            label: wordsFor(labels.noseBridges, noseBridge),
            hint: wordsFor(labels.noseBridgeHints, noseBridge),
        })),
    },
    {
        key: 'tuning',
        label: labels.attributes.tuning,
        options: tunings.map((tuning) => ({ value: tuning, label: wordsFor(labels.tunings, tuning) })),
    },
    {
        key: 'gaze',
        label: labels.attributes.gaze,
        options: gazes.map((gaze) => ({ value: gaze, label: wordsFor(labels.gazes, gaze) })),
    },
    {
        key: 'background',
        label: labels.attributes.background,
        options: recordedBackgrounds.map((background) => ({
            value: background,
            label: wordsFor(labels.backgrounds, background),
            hint: labels.backgroundHint,
        })),
    },
]

const chosenIn = (group: Group): readonly string[] => filters.value[group.key]

/** Takes values of the group's own options only, which the chips guarantee. */
function choose(group: Group, values: readonly string[]): void {
    filters.value = { ...filters.value, [group.key]: values }
}

function toggle(group: Group, value: string): void {
    choose(
        group,
        toggledChoice(
            chosenIn(group),
            value,
            group.options.map((option) => option.value),
        ),
    )
}

function clearAll(): void {
    filters.value = noFilters()
}
</script>

<template>
    <section
        class="card filter-panel"
        :aria-label="words.heading"
    >
        <h2>{{ words.heading }}</h2>
        <p class="small muted">
            {{ words.hint }}
        </p>
        <div class="toolbar top">
            <div
                v-for="group in groups"
                :key="group.key"
                class="control-group"
            >
                <div
                    :id="`filter-${group.key}`"
                    class="field-label"
                >
                    {{ group.label }}
                </div>
                <div
                    class="chips"
                    role="group"
                    :aria-labelledby="`filter-${group.key}`"
                >
                    <button
                        type="button"
                        class="chip"
                        :class="{ on: chosenIn(group).length === 0 }"
                        :aria-pressed="chosenIn(group).length === 0"
                        @click="choose(group, [])"
                    >
                        {{ words.any }}
                    </button>
                    <button
                        v-for="option in group.options"
                        :key="option.value"
                        type="button"
                        class="chip"
                        :class="{ on: chosenIn(group).includes(option.value) }"
                        :aria-pressed="chosenIn(group).includes(option.value)"
                        :title="option.hint"
                        @click="toggle(group, option.value)"
                    >
                        {{ option.label }}
                    </button>
                </div>
            </div>
        </div>
        <slot />
        <button
            type="button"
            class="button ghost reset"
            :disabled="!filtersActive(filters)"
            @click="clearAll"
        >
            {{ words.reset }}
        </button>
    </section>
</template>

<style scoped>
/* In a container 40em or wider, the groups sit side by side and the reset button keeps its own width. */
.filter-panel {
  container-type: inline-size;
}
@container (max-width: 40em) {
  .toolbar {
    display: block;
  }
  .reset {
    width: 100%;
  }
}
</style>
