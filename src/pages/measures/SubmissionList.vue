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
import { swatchClassOf } from '../../components/seriesColour.ts'
import { routeHref } from '../../lib/hashRoute.ts'
import type { Tool } from '../../lib/submission.ts'
import type { ListedEntry } from '../../lib/storeSchema.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import AttributeCells from './AttributeCells.vue'
import FigureCells from './FigureCells.vue'
import IssueLink from './IssueLink.vue'
import RenderedCell from './RenderedCell.vue'
import { sortAfterClick, sortRowsBy } from '../../lib/listSort.ts'
import SortableHeader from '../../components/SortableHeader.vue'
import { useCompareState } from '../../state/compareState.ts'
import { useLocalMeasures } from '../../state/localMeasures.ts'
import { createSubmissionRows, submissionColumnsFor, type SubmissionColumn } from './submissionColumns.ts'
import type { MeasureNaming } from '../../state/localMeasures.ts'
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
const messages = useMessages()
const words = messages.measureList
const { removeLocalMeasure } = useLocalMeasures()

const rowsOf = createSubmissionRows()
const rows = computed(() => rowsOf(props.entries))

const headerColumns = computed(() => submissionColumnsFor(props.tool, messages))
const sortedRows = computed(() => sortRowsBy(rows.value, headerColumns.value, compareState.measureSort))

function sortBy(column: SubmissionColumn): void {
    compareState.measureSort = sortAfterClick(compareState.measureSort, column)
}

const tickedRows = computed(() => sortedRows.value.filter((row) => props.slots.has(row.issue)))
const tickAllLabel = computed(() => (tickedRows.value.length > 0 ? words.untickAll : words.tickAll))
const showLabelOf = (naming: MeasureNaming): string => (naming.local ? words.showYours : words.show(naming))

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
                        <span class="visually-hidden">{{ words.onRadar }}</span>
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
                    <SortableHeader
                        v-for="column in headerColumns"
                        :key="column.id"
                        :column="column"
                        :sort="compareState.measureSort"
                        @sort="sortBy(column)"
                    />
                </tr>
            </thead>
            <tbody>
                <tr
                    v-for="{ issue, entry, naming, figures, created, toolLink } in sortedRows"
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
                            :aria-label="showLabelOf(naming)"
                            @change="emit('toggle', issue)"
                        >
                    </td>
                    <td class="text-cell">
                        <span
                            class="swatch"
                            :class="swatchClassOf(slots.get(issue))"
                        /><template v-if="naming.local">
                            {{ words.you }}<span class="tag">{{ words.compareOnly }}</span>
                            <button
                                type="button"
                                class="remove-button small"
                                @click.stop="removeLocalMeasure(issue)"
                            >
                                {{ words.remove }}
                            </button>
                        </template>
                        <template v-else>
                            <a
                                :href="routeHref({ page: 'contributor', login: naming.sender })"
                                :title="words.senderTitle(naming)"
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
                    <AttributeCells :submission="entry.submission" />
                    <FigureCells :figures="figures" />
                    <RenderedCell :submission="entry.submission" />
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
