<script setup lang="ts">
/** Mean, spread, highest and count per direction and eye, and for the tool's figures. */
import { computed } from 'vue'
import type { CellStats } from '../../lib/storeSchema.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { directionRowsOf, figureRowsOf } from './statsRows.ts'

const props = defineProps<{ readonly stats: CellStats }>()

const messages = useMessages()
const words = messages.directionStats
const directionNames = messages.directions.short

const directionRows = computed(() => directionRowsOf(props.stats, messages.formatCount))
const figureRows = computed(() => figureRowsOf(props.stats, messages.formatCount))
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
                        v-for="(cell, cellIndex) in row.cells"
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
                        v-for="(cell, cellIndex) in row.cells"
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
