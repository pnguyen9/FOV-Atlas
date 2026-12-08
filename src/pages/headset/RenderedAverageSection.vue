<script setup lang="ts">
/** The model's averaged rendered field of view: mean, spread and count per value, and how much units differ. */
import { computed } from 'vue'
import { formatDegrees } from '../../lib/degrees.ts'
import { unitDifferenceSentence } from '../../i18n/sentences.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { renderedSummaries, unitDifference, type RenderedAverage } from '../../lib/renderedAverage.ts'
import { loadedValue, type Loaded } from '../../lib/publishedFiles.ts'

const props = defineProps<{
  /** Null while loading; a loaded null when the model has no average. */
  readonly average: Loaded<RenderedAverage | null> | null
}>()

const words = useMessages().renderedAverage
const loadedAverage = computed(() => loadedValue(props.average))

const rows = computed(() =>
  loadedAverage.value === null
    ? []
    : renderedSummaries(loadedAverage.value).map(({ name, summary }) => ({
        name,
        meanAndSpread: `${formatDegrees(summary.mean)} ± ${formatDegrees(summary.sigma)}`,
        count: summary.count,
        range: summary.min === summary.max ? formatDegrees(summary.min) : `${formatDegrees(summary.min)} to ${formatDegrees(summary.max)}`,
      })),
)

const warning = computed(() => {
  const difference = loadedAverage.value === null ? null : unitDifference(loadedAverage.value)
  return difference === null ? null : unitDifferenceSentence(words, difference)
})
</script>

<template>
  <section
    class="rendered-average"
    aria-labelledby="rendered-average-heading"
  >
    <h2 id="rendered-average-heading">
      Average rendered field of view
    </h2>
    <p
      v-if="average === null"
      class="muted"
    >
      Loading…
    </p>
    <p
      v-else-if="!average.ok"
      class="problem"
    >
      The average rendered field of view couldn't be loaded. Try again in a moment.
    </p>
    <p
      v-else-if="loadedAverage === null"
      class="muted"
    >
      No average yet: it needs a FOV Atlas measure of this model without driver tuning, since tuning changes what the
      headset draws.
    </p>
    <template v-else>
      <p class="small muted">
        What headsets of this model draw for each eye, the most anyone can see with them, averaged over
        {{ loadedAverage.count }} {{ loadedAverage.count === 1 ? 'FOV Atlas measure' : 'FOV Atlas measures' }} without
        driver tuning. It's the reference for FOV Atlas, VR Headset Picker and TestHMD measures. Each figure is the mean
        ± its spread (standard deviation).
      </p>
      <p
        v-if="warning !== null"
        class="note unit-warning"
      >
        {{ warning }}: they don't all draw the same picture.
      </p>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th
                class="text-cell"
                scope="col"
              >
                Figure
              </th>
              <th scope="col">
                Mean ± σ
              </th>
              <th scope="col">
                Measures
              </th>
              <th scope="col">
                Lowest to highest
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in rows"
              :key="row.name"
            >
              <td class="text-cell">
                {{ words.valueLabels[row.name] }}
              </td>
              <td>{{ row.meanAndSpread }}</td>
              <td>{{ row.count }}</td>
              <td>{{ row.range }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="small muted">
        Edges are angles from straight ahead. Widths and heights are across each eye's own picture.
      </p>
    </template>
  </section>
</template>

<style scoped>
.rendered-average {
  margin-top: 24px;
}
</style>
