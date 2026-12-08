<script setup lang="ts">
/**
 * The soft filters: any ticked choice within a group, and every group. "Any" clears its group, and
 * ticking every choice of a group means the same as "Any". Each page binds the filters it keeps.
 */
import { wordsFor } from '../i18n/messages.ts'
import { useMessages } from '../i18n/useMessages.ts'
import { filtersActive, noFilters, toggledChoice, type FilterChoices, type FilterCounts } from '../lib/fovStats.ts'
import { tunings } from '../lib/storeSchema.ts'
import { eyeDepths, gazes, noseBridges } from '../lib/submission.ts'
import MatchCount from './MatchCount.vue'

defineProps<{
  /**
   * Measures passing the filters and all measures, or null before a tool is picked. Left out on a
   * page that counts beside each tool's table.
   */
  readonly counts?: FilterCounts | null | undefined
}>()
const filters = defineModel<FilterChoices>('filters', { required: true })

const messages = useMessages()
const words = messages.filters
const labels = messages.measureLabels

interface Group {
  readonly key: keyof FilterChoices
  readonly label: string
  readonly options: readonly { readonly value: string; readonly label: string; readonly hint?: string }[]
  readonly chosen: () => readonly string[]
  /** Takes values of the group's own options only, which the chips guarantee. */
  readonly choose: (values: readonly string[]) => void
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
    chosen: () => filters.value.eyeDepth,
    choose: (values) => (filters.value = { ...filters.value, eyeDepth: values as FilterChoices['eyeDepth'] }),
  },
  {
    key: 'noseBridge',
    label: labels.attributes.noseBridge,
    options: noseBridges.map((noseBridge) => ({
      value: noseBridge,
      label: wordsFor(labels.noseBridges, noseBridge),
      hint: wordsFor(labels.noseBridgeHints, noseBridge),
    })),
    chosen: () => filters.value.noseBridge,
    choose: (values) => (filters.value = { ...filters.value, noseBridge: values as FilterChoices['noseBridge'] }),
  },
  {
    key: 'tuning',
    label: labels.attributes.tuning,
    options: tunings.map((tuning) => ({ value: tuning, label: wordsFor(labels.tunings, tuning) })),
    chosen: () => filters.value.tuning,
    choose: (values) => (filters.value = { ...filters.value, tuning: values as FilterChoices['tuning'] }),
  },
  {
    key: 'gaze',
    label: labels.attributes.gaze,
    options: gazes.map((gaze) => ({ value: gaze, label: wordsFor(labels.gazes, gaze) })),
    chosen: () => filters.value.gaze,
    choose: (values) => (filters.value = { ...filters.value, gaze: values as FilterChoices['gaze'] }),
  },
]

function toggle(group: Group, value: string): void {
  group.choose(
    toggledChoice(
      group.chosen(),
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
          :class="{ on: group.chosen().length === 0 }"
          :aria-pressed="group.chosen().length === 0"
          @click="group.choose([])"
        >
          {{ words.any }}
        </button>
        <button
          v-for="option in group.options"
          :key="option.value"
          type="button"
          class="chip"
          :class="{ on: group.chosen().includes(option.value) }"
          :aria-pressed="group.chosen().includes(option.value)"
          :title="option.hint"
          @click="toggle(group, option.value)"
        >
          {{ option.label }}
        </button>
      </div>
    </div>
    <MatchCount
      v-if="counts !== null && counts !== undefined"
      :counts="counts"
    />
    <p
      v-else-if="counts === null"
      class="small muted"
    >
      {{ words.pickTool }}
    </p>
    <button
      type="button"
      class="button ghost wide"
      :disabled="!filtersActive(filters)"
      @click="clearAll"
    >
      {{ words.reset }}
    </button>
  </section>
</template>
