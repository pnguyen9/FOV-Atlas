<script setup lang="ts">
/**
 * One row per headset model for the chosen tool. Ticking a row puts the headset on the radar;
 * clicking it opens the headset's page. The measures ticked for the headsets sit on top, sorted
 * among themselves.
 */
import { computed } from 'vue'
import { formatCell, type CompareRow, type MeasureRow } from '../columns.ts'
import { useCompareTable } from './useCompareTable.ts'
import { routeHref } from '../../lib/hashRoute.ts'
import { angleOriginOf, hasViewArea, readsOwnEdges, showsRenderedAverage, type Tool } from '../../lib/submission.ts'
import { seriesSlotCount, useCompareState } from '../../state/compareState.ts'
import LinkInMessage from '../../components/LinkInMessage.vue'
import SortableHeader from '../../components/SortableHeader.vue'
import { colourClass, swatchClassOf } from '../../components/seriesColour.ts'
import { useNavigate } from '../../state/route.ts'
import { aroundValue } from '../../i18n/sentences.ts'
import { useMessages } from '../../i18n/useMessages.ts'

const props = defineProps<{
    readonly tool: Tool
    readonly rows: readonly CompareRow[]
    readonly measureRows: readonly MeasureRow[]
    /** Whether every series colour is taken. */
    readonly full: boolean
}>()

const { toggleHeadset, toggleMeasure } = useCompareState()
const navigate = useNavigate()
const words = useMessages().compare.table
const highestByArea = aroundValue((link) => words.highestByArea({ link }))
const { shownColumns, columnChips, shownSort, headsetRows, pickedRows, unitWarnings, sortBy, toggleColumn } = useCompareTable({
    tool: () => props.tool,
    rows: () => props.rows,
    measureRows: () => props.measureRows,
})
const groupSpan = computed(() => shownColumns.value.length + 2)

function openHeadset(headset: string): void {
    navigate({ page: 'headset', headset })
}

</script>

<template>
    <div class="table-wrap">
        <table class="data-table">
            <thead>
                <tr>
                    <th
                        class="pick"
                        scope="col"
                    >
                        <span class="visually-hidden">{{ words.onRadar }}</span>
                    </th>
                    <th
                        class="text-cell"
                        scope="col"
                    >
                        {{ words.headset }}
                    </th>
                    <SortableHeader
                        v-for="column in shownColumns"
                        :key="column.id"
                        :column="column"
                        :sort="shownSort"
                        @sort="sortBy(column.id)"
                    />
                </tr>
            </thead>
            <tbody>
                <template v-if="pickedRows.length > 0">
                    <tr class="group-row">
                        <th
                            :colspan="groupSpan"
                            scope="colgroup"
                        >
                            {{ words.pickedMeasures }}
                        </th>
                    </tr>
                    <tr
                        v-for="{ row, header, stopComparing } in pickedRows"
                        :key="row.key"
                        class="measure-row"
                    >
                        <td class="pick">
                            <input
                                type="checkbox"
                                checked
                                :aria-label="stopComparing"
                                @change="toggleMeasure(row.headset, row.issue)"
                            >
                        </td>
                        <td class="text-cell">
                            <span
                                class="swatch"
                                :class="colourClass(row.slot)"
                            /><LinkInMessage
                                :message="header"
                                :href="routeHref({ page: 'headset', headset: row.headset })"
                                :label="row.name"
                            />
                        </td>
                        <td
                            v-for="column in shownColumns"
                            :key="column.id"
                        >
                            {{ formatCell(column, row) }}
                        </td>
                    </tr>
                    <tr class="group-row">
                        <th
                            :colspan="groupSpan"
                            scope="colgroup"
                        >
                            {{ words.allMeasures }}
                        </th>
                    </tr>
                </template>
                <tr
                    v-for="{ row, slot } in headsetRows"
                    :key="row.key"
                    class="clickable"
                    @click="openHeadset(row.headset)"
                >
                    <td
                        class="pick"
                        @click.stop
                    >
                        <input
                            type="checkbox"
                            :checked="slot !== undefined"
                            :disabled="full && slot === undefined"
                            :aria-label="words.showOnRadar({ name: row.name })"
                            @change="toggleHeadset(row.headset)"
                        >
                    </td>
                    <td class="text-cell">
                        <span
                            class="swatch"
                            :class="swatchClassOf(slot)"
                        /><a
                            :href="routeHref({ page: 'headset', headset: row.headset })"
                            @click.stop
                        >{{ row.name }}</a>
                        <span
                            v-if="row.figures === null"
                            class="tag"
                        >{{ words.couldntLoad }}</span>
                        <span
                            v-else-if="row.figures.count === 0"
                            class="tag"
                        >{{ words.noMatch }}</span>
                    </td>
                    <td
                        v-for="column in shownColumns"
                        :key="column.id"
                    >
                        {{ formatCell(column, row) }}
                    </td>
                </tr>
            </tbody>
        </table>
    </div>
    <p
        v-for="warning in unitWarnings"
        :key="warning.headset"
        class="note unit-warning"
    >
        {{ warning.text }}
    </p>
    <p
        v-if="full"
        class="small muted"
    >
        {{ words.slotLimit({ count: seriesSlotCount }) }}
    </p>
    <h3>{{ words.columns }}</h3>
    <div
        class="chips"
        role="group"
        :aria-label="words.columns"
    >
        <button
            v-for="{ column, shown } in columnChips"
            :key="column.id"
            type="button"
            class="chip"
            :class="{ on: shown }"
            :aria-pressed="shown"
            :title="column.title"
            @click="toggleColumn(column.id)"
        >
            {{ column.label }}
        </button>
    </div>
    <p
        v-if="hasViewArea(tool)"
        class="small muted"
    >
        <LinkInMessage
            :message="highestByArea"
            :href="routeHref({ page: 'method', section: 'highest' })"
            :label="words.why"
        />
    </p>
    <p
        v-if="angleOriginOf(tool) === 'picture'"
        class="small muted"
    >
        {{ words.perEye }}
    </p>
    <p
        v-else-if="readsOwnEdges(tool)"
        class="small muted"
    >
        {{ words.ownEdges }}
    </p>
    <p
        v-if="showsRenderedAverage(tool)"
        class="small muted"
    >
        {{ words.modelAverage }}
    </p>
</template>

<style scoped>
.group-row th {
  text-align: left;
  font-weight: 600;
  background: var(--surface-2);
}
.measure-row {
  background: var(--accent-soft);
}
</style>
