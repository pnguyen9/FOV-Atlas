<script setup lang="ts">
/**
 * One row per headset model for the chosen tool. Ticking a row puts the headset on the radar;
 * clicking it opens the headset's page. The measures ticked for the headsets sit on top, sorted
 * among themselves.
 */
import { computed } from 'vue'
import { columnsFor, formatCell, sortColumnOf, sortRows, toggledColumns, unitWarningsOf, type CompareRow, type MeasureRow } from '../columns.ts'
import type { CompareColumnId } from '../../lib/compareColumnIds.ts'
import { routeHref } from '../../lib/hashRoute.ts'
import { nextSort } from '../../lib/listSort.ts'
import { formatDegrees } from '../../lib/degrees.ts'
import { angleOriginOf, hasViewArea, readsOwnEdges, showsRenderedAverage, type Tool } from '../../lib/submission.ts'
import { seriesSlotCount, slotOf, useCompareState } from '../../state/compareState.ts'
import LinkInMessage from '../../components/LinkInMessage.vue'
import SortableHeader from '../../components/SortableHeader.vue'
import { colourClass, swatchClassOf } from '../../components/seriesColour.ts'
import { useNavigate } from '../../state/route.ts'
import { aroundValue, type AroundValue } from '../../i18n/sentences.ts'
import { useMessages } from '../../i18n/useMessages.ts'

const props = defineProps<{
    readonly tool: Tool
    readonly rows: readonly CompareRow[]
    readonly measureRows: readonly MeasureRow[]
    /** Whether every series colour is taken. */
    readonly full: boolean
}>()

const compareState = useCompareState()
const navigate = useNavigate()
const messages = useMessages()
const words = messages.compare.table
const highestByArea = aroundValue((link) => words.highestByArea({ link }))
const { toggleHeadset, toggleMeasure } = compareState

const columns = computed(() => columnsFor(props.tool, messages.compare))
const shownIds = computed(() => compareState.columns[props.tool])
const shownColumns = computed(() => columns.value.filter((column) => shownIds.value.includes(column.id)))
const sortColumn = computed(() => sortColumnOf(shownColumns.value, compareState.sort.column))
const sortedRows = computed(() =>
    sortColumn.value === undefined ? [...props.rows] : sortRows(props.rows, sortColumn.value, compareState.sort.descending),)

/** A picked measure's row header, cut around its headset's name, which links to the headset's page. */
const measureHeaderOf = ({ naming }: MeasureRow): AroundValue =>
    aroundValue((headset) =>
        naming.local ? words.measureRowYours({ headset }) : words.measureRow({ headset, sender: naming.sender, issue: naming.issue }),)
/** A picked measure's tick box, naming the measure it takes off. */
const stopComparingOf = ({ naming }: MeasureRow): string =>
    naming.local ? words.stopComparingYours : words.stopComparing({ sender: naming.sender, issue: naming.issue })
const pickedRows = computed(() =>
    (sortColumn.value === undefined ? props.measureRows : sortRows(props.measureRows, sortColumn.value, compareState.sort.descending)).map((row) => ({
        row,
        header: measureHeaderOf(row),
        stopComparing: stopComparingOf(row),
    })),)
const groupSpan = computed(() => shownColumns.value.length + 2)

/** The sort the table shows: a column the tool lacks gives way to the first shown one. */
const shownSort = computed(() => ({ column: sortColumn.value?.id ?? null, descending: compareState.sort.descending }))

function sortBy(id: CompareColumnId): void {
    compareState.sort = nextSort(shownSort.value, id, true)
}

/** Writes the compare state only when the shown columns change: the last shown column can't be hidden. */
function toggleColumn(id: CompareColumnId): void {
    const toggled = toggledColumns(
        columns.value.map((column) => column.id),
        shownIds.value,
        id,
    )

    if (toggled !== shownIds.value) compareState.columns[props.tool] = toggled
}

const unitWarnings = computed(() =>
    unitWarningsOf(sortedRows.value, shownColumns.value).map(({ headset, name, degrees }) => ({
        headset,
        text: words.unitWarning({ name, degrees: formatDegrees(degrees) }),
    })),)

/** Each headset row with its colour slot, undefined while the headset is not ticked. */
const headsetRows = computed(() => sortedRows.value.map((row) => ({ row, slot: slotOf(compareState.picks, row.headset) })))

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
            v-for="column in columns"
            :key="column.id"
            type="button"
            class="chip"
            :class="{ on: shownIds.includes(column.id) }"
            :aria-pressed="shownIds.includes(column.id)"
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
