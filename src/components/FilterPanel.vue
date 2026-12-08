<script setup lang="ts">
/**
 * The soft filters: any ticked choice within a group, and every group. "Any" clears its group, and
 * ticking every choice of a group means the same as "Any".
 */
import { computed } from 'vue'
import { wordsFor } from '../i18n/messages.ts'
import { aroundValue } from '../i18n/sentences.ts'
import { useMessages } from '../i18n/useMessages.ts'
import { useCompareState } from '../state/compareState.ts'
import type { FilterChoices } from '../lib/fovStats.ts'
import { tunings } from '../lib/storeSchema.ts'
import { eyeDepths, gazes, noseBridges } from '../lib/submission.ts'

const props = defineProps<{
  /** Measures passing the filters and all measures, or null before a tool is picked. */
  readonly counts: { readonly matching: number; readonly total: number; readonly toolName: string } | null
}>()

const compareState = useCompareState()
const messages = useMessages()
const words = messages.filters
const labels = messages.measureLabels

/** How many measures match, cut around the matching count, which the template shows in bold. */
const matchCount = computed(() => {
  const counts = props.counts
  if (counts === null) return null
  return {
    matching: counts.matching,
    ...aroundValue((matching) => words.matchCount({ matching, total: counts.total, tool: counts.toolName })),
  }
})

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
    label: words.groups.eyeDepth,
    options: eyeDepths.map((eyeDepth) => ({
      value: eyeDepth,
      label: wordsFor(labels.eyeDepths, eyeDepth),
      hint: wordsFor(labels.eyeDepthHints, eyeDepth),
    })),
    chosen: () => compareState.filters.eyeDepth,
    choose: (values) => (compareState.filters.eyeDepth = values as FilterChoices['eyeDepth']),
  },
  {
    key: 'noseBridge',
    label: words.groups.noseBridge,
    options: noseBridges.map((noseBridge) => ({
      value: noseBridge,
      label: wordsFor(labels.noseBridges, noseBridge),
      hint: wordsFor(labels.noseBridgeHints, noseBridge),
    })),
    chosen: () => compareState.filters.noseBridge,
    choose: (values) => (compareState.filters.noseBridge = values as FilterChoices['noseBridge']),
  },
  {
    key: 'tuning',
    label: words.groups.tuning,
    options: tunings.map((tuning) => ({ value: tuning, label: wordsFor(labels.tunings, tuning) })),
    chosen: () => compareState.filters.tuning,
    choose: (values) => (compareState.filters.tuning = values as FilterChoices['tuning']),
  },
  {
    key: 'gaze',
    label: words.groups.gaze,
    options: gazes.map((gaze) => ({ value: gaze, label: wordsFor(labels.gazes, gaze) })),
    chosen: () => compareState.filters.gaze,
    choose: (values) => (compareState.filters.gaze = values as FilterChoices['gaze']),
  },
]

function toggle(group: Group, value: string): void {
  const current = group.chosen()
  const next = current.includes(value) ? current.filter((item) => item !== value) : [...current, value]
  group.choose(next.length === group.options.length ? [] : next)
}

const anyActive = computed(() => groups.some((group) => group.chosen().length > 0))

function clearAll(): void {
  for (const group of groups) group.choose([])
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
    <p
      v-if="matchCount !== null"
      class="small match-count"
    >
      {{ matchCount.before }}<strong>{{ matchCount.matching }}</strong>{{ matchCount.after }}
    </p>
    <p
      v-else
      class="small muted"
    >
      {{ words.pickTool }}
    </p>
    <button
      type="button"
      class="button ghost wide"
      :disabled="!anyActive"
      @click="clearAll"
    >
      {{ words.reset }}
    </button>
  </section>
</template>
