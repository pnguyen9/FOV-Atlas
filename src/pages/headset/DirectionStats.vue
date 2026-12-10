<script setup lang="ts">
/** Mean, spread, highest and count per direction and eye, and for the tool's figures. */
import { computed } from 'vue'
import { formatDegrees } from '../../lib/degrees.ts'
import { summarize, type Summary } from '../../lib/fovStats.ts'
import { directions } from '../../lib/submission.ts'
import type { CellStats } from '../../lib/storeSchema.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { listedFigures } from './listedFigures.ts'

const props = defineProps<{ readonly stats: CellStats }>()

const messages = useMessages()
const words = messages.directionStats
const directionNames = messages.directions.short

const directionRows = computed(() => {
    const leftStats = new Map(Object.entries(props.stats.left))
    const rightStats = new Map(Object.entries(props.stats.right))

    return directions.flatMap((direction) => {
        const left = leftStats.get(direction)
        const right = rightStats.get(direction)

        if (left === undefined && right === undefined) return []
        return [
            {
                direction,
                left: left === undefined ? undefined : summarize(left),
                right: right === undefined ? undefined : summarize(right),
            },
        ]
    })
})

const figureRows = computed(() => {
    const stats = new Map(Object.entries(props.stats.figures))

    return listedFigures.flatMap((figure) => {
        const stat = stats.get(figure)

        return stat === undefined ? [] : [{ figure, summary: summarize(stat) }]
    })
})

const cells = (summary: Summary | undefined): string[] =>
    summary === undefined
        ? ['—', '—', '—', '—']
        : [formatDegrees(summary.mean), formatDegrees(summary.sigma), formatDegrees(summary.highest), String(summary.count)]
</script>

<template>
    <div class="table-wrap">
        <table class="data-table">
            <thead>
                <tr>
                    <th
                        class="text-cell"
                        scope="col"
                    >
                        {{ words.figure }}
                    </th>
                    <th scope="col">
                        {{ words.mean }}
                    </th>
                    <th scope="col">
                        {{ words.sigma }}
                    </th>
                    <th scope="col">
                        {{ words.highest }}
                    </th>
                    <th scope="col">
                        {{ words.count }}
                    </th>
                </tr>
            </thead>
            <tbody>
                <tr
                    v-for="row in figureRows"
                    :key="row.figure"
                >
                    <th
                        class="text-cell"
                        scope="row"
                    >
                        {{ words.figureNames[row.figure] }}
                    </th>
                    <td
                        v-for="(cell, cellIndex) in cells(row.summary)"
                        :key="cellIndex"
                    >
                        {{ cell }}
                    </td>
                </tr>
            </tbody>
        </table>
    </div>
    <div class="table-wrap direction-table">
        <table class="data-table">
            <caption class="visually-hidden">
                {{ words.perDirection }}
            </caption>
            <thead>
                <tr>
                    <th
                        class="text-cell"
                        scope="col"
                        rowspan="2"
                    >
                        {{ words.direction }}
                    </th>
                    <th
                        scope="colgroup"
                        colspan="4"
                    >
                        {{ words.leftEye }}
                    </th>
                    <th
                        scope="colgroup"
                        colspan="4"
                    >
                        {{ words.rightEye }}
                    </th>
                </tr>
                <tr>
                    <template
                        v-for="eye in ['left', 'right']"
                        :key="eye"
                    >
                        <th scope="col">
                            {{ words.mean }}
                        </th>
                        <th scope="col">
                            {{ words.sigma }}
                        </th>
                        <th scope="col">
                            {{ words.highest }}
                        </th>
                        <th scope="col">
                            {{ words.countShort }}
                        </th>
                    </template>
                </tr>
            </thead>
            <tbody>
                <tr
                    v-for="row in directionRows"
                    :key="row.direction"
                >
                    <th
                        class="text-cell"
                        scope="row"
                    >
                        {{ directionNames[row.direction] }}
                    </th>
                    <td
                        v-for="(cell, cellIndex) in [...cells(row.left), ...cells(row.right)]"
                        :key="cellIndex"
                    >
                        {{ cell }}
                    </td>
                </tr>
            </tbody>
        </table>
    </div>
</template>

<style scoped>
.direction-table {
  margin-top: 12px;
}
</style>
