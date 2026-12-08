<script setup lang="ts">
/**
 * Each published measure of the headset with the chosen tool, newest first. "Sent by" is the
 * public GitHub name the measure came from, leading to everything that person sent, followed by
 * the issue it was sent in, the day it was opened and, for a measure sent as a link, the tool's own
 * page of the result: the site has no accounts, so people find their own measures by name. The
 * visitor's own compare-only measures (see `localMeasures.ts`) say "you" and can be removed. Each
 * header sorts the list by its column, and the header tick box ticks or unticks every row at once.
 */
import { computed } from 'vue'
import { eyeDepthOptions, faceFitOptionOf, noseBridgeOptions, type FaceFitOption } from '../../components/faceFit.ts'
import { gazeLabelOf, tuningLabelOf } from '../../components/measureLabels.ts'
import { wordsFor } from '../../i18n/messages.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { cornerMaskReportOf } from '../../lib/ceiling.ts'
import { routeHref } from '../../lib/hashRoute.ts'
import type { EyeDepth, NoseBridge, Tool } from '../../lib/submission.ts'
import { tuningOf, type ListedEntry, type StoredEntry } from '../../lib/submissionStore.ts'
import { measureListCells, measureListColumnsFor, type MeasureListCell } from '../compare/columns.ts'
import IssueLink from './IssueLink.vue'
import { nextSort, sortByValue, sortDirectionOf, sortMarkOf, type SortValue } from '../../lib/listSort.ts'
import { useCompareState } from '../../state/compareState.ts'
import { measureNamingOf, useLocalMeasures, type MeasureNaming } from '../../state/localMeasures.ts'
import { sentDetailsOf, type SentDetails } from './sentDetails.ts'
import ToolResultLink from './ToolResultLink.vue'

const props = defineProps<{
  readonly tool: Tool
  readonly entries: readonly ListedEntry[]
  /** The colour slot of each ticked measure, by issue. */
  readonly slots: ReadonlyMap<number, number>
  readonly full: boolean
}>()
const emit = defineEmits<{ toggle: [issue: number] }>()

const compareState = useCompareState()
const ceilingWords = useMessages().ceiling
const { removeLocalMeasure } = useLocalMeasures()

interface EntryCells extends SentDetails {
  readonly figures: readonly MeasureListCell[]
  readonly eyeDepth: FaceFitOption<EyeDepth> | undefined
  readonly noseBridge: FaceFitOption<NoseBridge> | undefined
}

/** A stored entry never changes, so its cells are worked out once, when it is first listed. */
const cellsByEntry = new WeakMap<StoredEntry, EntryCells>()

function cellsOf(entry: StoredEntry): EntryCells {
  const known = cellsByEntry.get(entry)
  if (known !== undefined) return known
  const { submission } = entry
  const cells: EntryCells = {
    figures: measureListCells(submission),
    eyeDepth: faceFitOptionOf(eyeDepthOptions, submission.face.eyeDepth),
    noseBridge: faceFitOptionOf(noseBridgeOptions, submission.face.noseBridge),
    ...sentDetailsOf(entry),
  }
  cellsByEntry.set(entry, cells)
  return cells
}

interface Row extends EntryCells {
  readonly issue: number
  readonly entry: StoredEntry
  readonly naming: MeasureNaming
}

const rows = computed<Row[]>(() =>
  props.entries.map((listed) => ({ issue: listed.issue, entry: listed.entry, naming: measureNamingOf(listed), ...cellsOf(listed.entry) })),
)

interface HeaderColumn {
  readonly id: string
  readonly label: string
  readonly title?: string | undefined
  /** Words, left-aligned and sorted A to Z first; figures sort largest first. */
  readonly words: boolean
  readonly value: (row: Row) => SortValue
}

/** The rank of a face-fit answer in its options, so face fits sort from one end of the scale to the other. */
const rankOf = <Value extends string>(options: readonly FaceFitOption<Value>[], option: FaceFitOption<Value> | undefined): number | undefined =>
  option === undefined ? undefined : options.indexOf(option)

const headerColumns = computed<HeaderColumn[]>(() => [
  { id: 'sender', label: 'Sent by', words: true, value: (row) => row.naming.sender },
  { id: 'eyeDepth', label: 'Eyes vs brow', words: true, value: (row) => rankOf(eyeDepthOptions, row.eyeDepth) },
  { id: 'noseBridge', label: 'Nose bridge', words: true, value: (row) => rankOf(noseBridgeOptions, row.noseBridge) },
  { id: 'tuning', label: 'Tuning', words: true, value: (row) => tuningLabelOf(tuningOf(row.entry.submission)) },
  { id: 'gaze', label: 'Gaze', words: true, value: (row) => gazeLabelOf(row.entry.submission.gaze) },
  { id: 'ipd', label: 'IPD', words: false, value: (row) => row.entry.submission.ipd ?? undefined },
  ...measureListColumnsFor(props.tool).map(
    (column, columnIndex): HeaderColumn => ({
      id: column.id,
      label: column.label,
      title: column.title,
      words: false,
      value: (row) => row.figures.at(columnIndex)?.value,
    }),
  ),
  { id: 'rendered', label: 'Rendered', words: true, value: (row) => wordsFor(ceilingWords.source, row.entry.submission.ceiling.source) },
  { id: 'facialInterface', label: 'Facial interface', words: true, value: (row) => row.entry.submission.facialInterface || undefined },
])

/** A column the tool's list lacks keeps the list's own order. */
const sortColumn = computed(() => headerColumns.value.find((column) => column.id === compareState.measureSort.column))
const sortedRows = computed(() =>
  sortColumn.value === undefined ? rows.value : sortByValue(rows.value, sortColumn.value.value, compareState.measureSort.descending),
)

function sortBy(column: HeaderColumn): void {
  compareState.measureSort = nextSort(compareState.measureSort, column.id, !column.words)
}

const tickedRows = computed(() => sortedRows.value.filter((row) => props.slots.has(row.issue)))
const tickAllLabel = computed(() =>
  tickedRows.value.length > 0 ? 'Take every measure off the radar' : 'Show the measures on the radar, from the top of the list while colours last',
)

/** Unticks every ticked row, or with none ticked, ticks them from the top until no colour is left. */
function toggleAll(): void {
  for (const row of tickedRows.value.length > 0 ? tickedRows.value : sortedRows.value) emit('toggle', row.issue)
}
</script>

<template>
  <div class="table-wrap">
    <table class="data-table measures-table">
      <thead>
        <tr>
          <th
            class="pick"
            scope="col"
          >
            <span class="visually-hidden">On the radar</span>
            <input
              type="checkbox"
              :checked="tickedRows.length > 0 && tickedRows.length === rows.length"
              :indeterminate="tickedRows.length > 0 && tickedRows.length < rows.length"
              :disabled="tickedRows.length === 0 && full"
              :aria-label="tickAllLabel"
              :title="tickAllLabel"
              @change="toggleAll"
            >
          </th>
          <th
            v-for="column in headerColumns"
            :key="column.id"
            :class="{ 'text-cell': column.words }"
            scope="col"
            :title="column.title"
            :aria-sort="sortDirectionOf(compareState.measureSort, column.id)"
          >
            <button
              type="button"
              @click="sortBy(column)"
            >
              {{ column.label }}{{ sortMarkOf(compareState.measureSort, column.id) }}
            </button>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="{ issue, entry, naming, figures, eyeDepth, noseBridge, created, toolLink } in sortedRows"
          :key="issue"
          class="clickable"
          :class="{ picked: slots.has(issue) }"
          @click="emit('toggle', issue)"
        >
          <td
            class="pick"
            @click.stop
          >
            <input
              type="checkbox"
              :checked="slots.has(issue)"
              :disabled="full && !slots.has(issue)"
              :aria-label="`Show ${naming.ariaName} on the radar`"
              @change="emit('toggle', issue)"
            >
          </td>
          <td class="text-cell">
            <span
              class="swatch"
              :class="slots.has(issue) ? `series-${slots.get(issue)}` : undefined"
            /><template v-if="naming.issue === null">
              {{ naming.sender }}<span class="tag">compare only</span>
              <button
                type="button"
                class="remove-button small"
                @click.stop="removeLocalMeasure(issue)"
              >
                Remove
              </button>
            </template>
            <template v-else>
              <a
                :href="routeHref({ page: 'contributor', login: naming.sender })"
                :title="`Every measure sent by ${naming.sender}`"
                @click.stop
              >{{ naming.sender }}</a>
              <IssueLink
                class="issue-link small"
                :issue="naming.issue"
                @click.stop
              />
            </template>
            <span
              v-if="created !== null || toolLink !== null"
              class="sent-details small muted"
            >
              <span v-if="created !== null">{{ created }}</span>
              <ToolResultLink
                v-if="toolLink !== null"
                :href="toolLink"
                :tool="tool"
                @click.stop
              />
            </span>
          </td>
          <td
            class="text-cell"
            :title="eyeDepth?.hint"
          >
            {{ eyeDepth?.label }}
          </td>
          <td
            class="text-cell"
            :title="noseBridge?.hint"
          >
            {{ noseBridge?.label }}
          </td>
          <td class="text-cell long-text">
            {{ tuningLabelOf(tuningOf(entry.submission)) }}
            <span
              v-if="entry.submission.tuning.details"
              class="details small muted"
            >{{ entry.submission.tuning.details }}</span>
          </td>
          <td class="text-cell">
            {{ gazeLabelOf(entry.submission.gaze) }}
          </td>
          <td>{{ entry.submission.ipd === null ? '—' : `${entry.submission.ipd} mm` }}</td>
          <td
            v-for="(figure, figureIndex) in figures"
            :key="figureIndex"
            :class="{ 'eye-pair': figure.parts.length > 1 }"
          >
            <span
              v-for="(value, valueIndex) in figure.parts"
              :key="valueIndex"
              class="figure-value"
            >{{ value }}</span>
          </td>
          <td class="text-cell">
            {{ ceilingWords.source[entry.submission.ceiling.source] }}<span class="tag">{{ ceilingWords.cornerMask[cornerMaskReportOf(entry.submission)] }}</span>
          </td>
          <td
            class="text-cell long-text"
            :title="entry.submission.note || undefined"
          >
            {{ entry.submission.facialInterface || '—' }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
/* Wrapping headers and words, and closer columns, keep the table within the page's main column. */
.measures-table th,
.measures-table td {
  padding-inline: 7px;
}
.measures-table th,
.measures-table .text-cell,
.measures-table .eye-pair {
  white-space: normal;
}
.figure-value {
  display: inline-block;
}
.figure-value + .figure-value {
  margin-left: 0.25em;
}
/* Tuning details and facial interfaces are free text people write to tell their measures apart, so they are shown whole. */
.long-text {
  min-width: 11em;
}
.details {
  display: block;
}
tr.picked {
  background: var(--accent-soft);
}
.issue-link {
  margin-left: 0.4em;
  color: var(--muted);
}
.sent-details {
  display: flex;
  flex-wrap: wrap;
  column-gap: 0.6em;
}
.remove-button {
  margin-left: 0.4em;
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}
</style>
