<script setup lang="ts">
/** The model's averaged rendered field of view: mean, spread and count per value, and how much units differ. */
import { computed } from 'vue'
import { formatDegrees } from '../../lib/degrees.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { unitDifference, type RenderedAverage } from '../../lib/renderedAverage.ts'
import { loadedValue, type Loaded } from '../../lib/publishedFiles.ts'
import { renderedAverageRowsOf } from './statsRows.ts'

const props = defineProps<{
    /** Null while loading; a loaded null when the model has no average. */
    readonly average: Loaded<RenderedAverage | null> | null
}>()

const messages = useMessages()
const words = messages.renderedAverage
const loadedAverage = computed(() => loadedValue(props.average))

const rows = computed(() => (loadedAverage.value === null ? [] : renderedAverageRowsOf(loadedAverage.value, messages)))

const warning = computed(() => {
    const difference = loadedAverage.value === null ? null : unitDifference(loadedAverage.value)

    return difference === null ? null : words.unitDifference({ degrees: formatDegrees(difference) })
})
</script>

<template>
    <section
        class="rendered-average"
        aria-labelledby="rendered-average-heading"
    >
        <h2 id="rendered-average-heading">
            {{ words.heading }}
        </h2>
        <p
            v-if="average === null"
            class="muted"
        >
            {{ words.loading }}
        </p>
        <p
            v-else-if="!average.ok"
            class="problem"
        >
            {{ words.failed }}
        </p>
        <p
            v-else-if="loadedAverage === null"
            class="muted"
        >
            {{ words.none }}
        </p>
        <template v-else>
            <p class="small muted">
                {{ words.intro({ count: loadedAverage.count }) }}
            </p>
            <p
                v-if="warning !== null"
                class="note unit-warning"
            >
                {{ warning }}
            </p>
            <div class="table-wrap">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th
                                class="text-cell"
                                scope="col"
                            >
                                {{ words.columns.figure }}
                            </th>
                            <th scope="col">
                                {{ words.columns.meanAndSpread }}
                            </th>
                            <th scope="col">
                                {{ words.columns.count }}
                            </th>
                            <th scope="col">
                                {{ words.columns.range }}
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
                {{ words.edgesNote }}
            </p>
        </template>
    </section>
</template>

<style scoped>
.rendered-average {
  margin-top: 24px;
}
</style>
