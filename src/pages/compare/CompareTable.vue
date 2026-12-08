<script setup lang="ts">
/**
 * One row per headset model for the chosen tool. Ticking a row puts the headset on the radar;
 * clicking it opens the headset's page. The measures ticked for the headsets sit on top, sorted
 * among themselves.
 */
import { computed } from 'vue'
import { columnsFor, formatCell, sortRows, type CompareRow, type MeasureRow } from './columns.ts'
import type { CompareColumnId } from '../../lib/compareColumnIds.ts'
import { formatDegrees } from '../../lib/degrees.ts'
import { routeHref } from '../../lib/hashRoute.ts'
import { nextSort, sortDirectionOf, sortMarkOf } from '../../lib/listSort.ts'
import { unitDifference } from '../../lib/renderedAverage.ts'
import { angleOriginOf, hasViewArea, readsOwnEdges, showsRenderedAverage, type Tool } from '../../lib/submission.ts'
import { seriesSlotCount, slotOf, useCompareState } from '../../state/compareState.ts'
import { useMessages } from '../../i18n/useMessages.ts'

const props = defineProps<{
  readonly tool: Tool
  readonly rows: readonly CompareRow[]
  readonly measureRows: readonly MeasureRow[]
}>()

const compareState = useCompareState()
const messages = useMessages()
const { slotsFull, toggleHeadset, toggleMeasure } = compareState

const columns = computed(() => columnsFor(props.tool))
const shownIds = computed(() => compareState.columns[props.tool])
const shownColumns = computed(() => columns.value.filter((column) => shownIds.value.includes(column.id)))
const sortColumn = computed(
  () => shownColumns.value.find((column) => column.id === compareState.sort.column) ?? shownColumns.value[0],
)
const sortedRows = computed(() =>
  sortColumn.value === undefined ? [...props.rows] : sortRows(props.rows, sortColumn.value, compareState.sort.descending),
)

const sortedMeasureRows = computed(() =>
  sortColumn.value === undefined ? [...props.measureRows] : sortRows(props.measureRows, sortColumn.value, compareState.sort.descending),
)
const groupSpan = computed(() => shownColumns.value.length + 2)

/** The sort the table shows: a column the tool lacks gives way to the first shown one. */
const shownSort = computed(() => ({ column: sortColumn.value?.id ?? null, descending: compareState.sort.descending }))

function sortBy(id: CompareColumnId): void {
  compareState.sort = nextSort(shownSort.value, id, true)
}

function toggleColumn(id: CompareColumnId): void {
  const shown = shownIds.value
  if (shown.includes(id)) {
    if (shown.length > 1) compareState.columns[props.tool] = shown.filter((column) => column !== id)
  } else {
    compareState.columns[props.tool] = columns.value.map((column) => column.id).filter((column) => column === id || shown.includes(column))
  }
}

/** Shown with the model-average columns: one line per model whose units report drawing noticeably different pictures. */
const unitWarnings = computed(() => {
  if (!shownColumns.value.some((column) => column.id.startsWith('averaged'))) return []
  const byHeadset = new Map<string, string>()
  for (const row of sortedRows.value) {
    const difference = row.averaged === null || row.averaged === undefined ? null : unitDifference(row.averaged)
    if (difference !== null && !byHeadset.has(row.headset)) byHeadset.set(row.headset, `${row.name}: ${messages.renderedAverage.unitDifference({ degrees: formatDegrees(difference) })}`)
  }
  return [...byHeadset].map(([headset, text]) => ({ headset, text }))
})

const full = computed(() => slotsFull())
const slotClass = (headset: string): string | undefined => {
  const slot = slotOf(compareState.picks, headset)
  return slot === undefined ? undefined : `series-${String(slot)}`
}
const picked = (headset: string): boolean => slotOf(compareState.picks, headset) !== undefined

function openHeadset(headset: string): void {
  window.location.hash = routeHref({ page: 'headset', headset })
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
            <span class="visually-hidden">On the radar</span>
          </th>
          <th
            class="text-cell"
            scope="col"
          >
            Headset
          </th>
          <th
            v-for="column in shownColumns"
            :key="column.id"
            scope="col"
            :title="column.title"
            :aria-sort="sortDirectionOf(shownSort, column.id)"
          >
            <button
              type="button"
              @click="sortBy(column.id)"
            >
              {{ column.label }}{{ sortMarkOf(shownSort, column.id) }}
            </button>
          </th>
        </tr>
      </thead>
      <tbody>
        <template v-if="sortedMeasureRows.length > 0">
          <tr class="group-row">
            <th
              :colspan="groupSpan"
              scope="colgroup"
            >
              Picked measures
            </th>
          </tr>
          <tr
            v-for="row in sortedMeasureRows"
            :key="row.key"
            class="measure-row"
          >
            <td class="pick">
              <input
                type="checkbox"
                checked
                :aria-label="`Stop comparing ${row.naming.ariaName}`"
                @change="toggleMeasure(row.headset, row.issue)"
              >
            </td>
            <td class="text-cell">
              <span
                class="swatch"
                :class="`series-${row.slot}`"
              /><a :href="routeHref({ page: 'headset', headset: row.headset })">{{ row.name }}</a> · {{ row.naming.sender }}<template v-if="row.naming.issue !== null">
                #{{ row.naming.issue }}
              </template>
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
              Headsets, all measures
            </th>
          </tr>
        </template>
        <tr
          v-for="row in sortedRows"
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
              :checked="picked(row.headset)"
              :disabled="full && !picked(row.headset)"
              :aria-label="`Show ${row.name} on the radar`"
              @change="toggleHeadset(row.headset)"
            >
          </td>
          <td class="text-cell">
            <span
              class="swatch"
              :class="slotClass(row.headset)"
            /><a
              :href="routeHref({ page: 'headset', headset: row.headset })"
              @click.stop
            >{{ row.name }}</a>
            <span
              v-if="row.figures === null"
              class="tag"
            >couldn't load</span>
            <span
              v-else-if="row.figures.count === 0"
              class="tag"
            >no match</span>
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
    {{ warning.text }}, so the model average is only a rough reference.
  </p>
  <p
    v-if="full"
    class="small muted"
  >
    The radar shows up to {{ seriesSlotCount }} headsets and measures at once.
  </p>
  <h3>Columns</h3>
  <div
    class="chips"
    role="group"
    aria-label="Columns"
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
    The highest measure is the one in which both eyes see the largest area, not the widest:
    <a :href="routeHref({ page: 'method', section: 'highest' })">why</a>.
  </p>
  <p
    v-if="angleOriginOf(tool) === 'picture'"
    class="small muted"
  >
    VR Headset Picker measures each eye from the centre of that eye's picture, so its widths and heights are given per
    eye (L / R: left eye / right eye), each compared with that same eye's rendered picture. Both eyes of a pair come
    from the same measure. The rendered horizontal and overlap are shown exactly as the link gives them.
  </p>
  <p
    v-else-if="readsOwnEdges(tool)"
    class="small muted"
  >
    Rendered figures were read from each measurer's own headset while they measured.
  </p>
  <p
    v-if="showsRenderedAverage(tool)"
    class="small muted"
  >
    “Model average” columns give the model's average rendered field of view, from its FOV Atlas measures without
    driver tuning.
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
