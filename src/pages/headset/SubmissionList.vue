<script setup lang="ts">
/**
 * Each published measure of the headset with the chosen tool, newest first. "Sent by" is the
 * public GitHub name the measure came from, leading to everything that person sent, followed by
 * the issue it was sent in, the day it was opened and, for a measure sent as a link, the tool's own
 * page of the result: the site has no accounts, so people find their own measures by name. The
 * visitor's own compare-only measures (see `localMeasures.ts`) say "you" and can be removed.
 */
import { computed } from 'vue'
import { eyeDepthOptions, faceFitOptionOf, noseBridgeOptions, type FaceFitOption } from '../../components/faceFit.ts'
import { gazeLabelOf, tuningLabelOf } from '../../components/measureLabels.ts'
import { ceilingWords, cornerMaskWords } from '../../lib/ceiling.ts'
import { routeHref } from '../../lib/hashRoute.ts'
import { issueUrl } from '../../lib/issueForm.ts'
import { toolNameOf, type EyeDepth, type NoseBridge, type Tool } from '../../lib/submission.ts'
import { issueDateOf, tuningOf, type ListedEntry, type StoredEntry } from '../../lib/submissionStore.ts'
import { toolResultLinkOf } from '../../lib/toolLink.ts'
import { measureListCells, measureListColumnsFor } from '../compare/columns.ts'
import { isLocalIssue, removeLocalMeasure } from '../compare/localMeasures.ts'

const props = defineProps<{
  readonly tool: Tool
  readonly entries: readonly ListedEntry[]
  /** The colour slot of each ticked measure, by issue. */
  readonly slots: ReadonlyMap<number, number>
  readonly full: boolean
}>()
const emit = defineEmits<{ toggle: [issue: number] }>()

const columns = computed(() => measureListColumnsFor(props.tool))
const toolName = computed(() => toolNameOf(props.tool))

interface EntryCells {
  /** Per figure column, its parts (see `measureListCells`). */
  readonly figures: readonly (readonly string[])[]
  readonly eyeDepth: FaceFitOption<EyeDepth> | undefined
  readonly noseBridge: FaceFitOption<NoseBridge> | undefined
  /** The day the issue was opened, or null when the data does not say. */
  readonly created: string | null
  readonly toolLink: string | null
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
    created: entry.created === undefined ? null : issueDateOf(entry.created),
    toolLink: toolResultLinkOf(submission),
  }
  cellsByEntry.set(entry, cells)
  return cells
}

const rows = computed(() => props.entries.map(({ issue, entry }) => ({ issue, entry, ...cellsOf(entry) })))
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
          </th>
          <th
            class="text-cell"
            scope="col"
          >
            Sent by
          </th>
          <th
            class="text-cell"
            scope="col"
          >
            Eyes vs brow
          </th>
          <th
            class="text-cell"
            scope="col"
          >
            Nose bridge
          </th>
          <th
            class="text-cell"
            scope="col"
          >
            Tuning
          </th>
          <th
            class="text-cell"
            scope="col"
          >
            Gaze
          </th>
          <th scope="col">
            IPD
          </th>
          <th
            v-for="column in columns"
            :key="column.id"
            scope="col"
            :title="column.title"
          >
            {{ column.label }}
          </th>
          <th
            class="text-cell"
            scope="col"
          >
            Rendered
          </th>
          <th
            class="text-cell"
            scope="col"
          >
            Facial interface
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="{ issue, entry, figures, eyeDepth, noseBridge, created, toolLink } in rows"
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
              :aria-label="isLocalIssue(issue) ? 'Show your measure on the radar' : `Show the measure sent by ${entry.author} in issue ${issue} on the radar`"
              @change="emit('toggle', issue)"
            >
          </td>
          <td class="text-cell">
            <span
              class="swatch"
              :class="slots.has(issue) ? `series-${slots.get(issue)}` : undefined"
            /><template v-if="isLocalIssue(issue)">
              you<span class="tag">compare only</span>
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
                :href="routeHref({ page: 'contributor', login: entry.author })"
                :title="`Every measure sent by ${entry.author}`"
                @click.stop
              >{{ entry.author }}</a>
              <a
                class="issue-link small"
                :href="issueUrl(issue)"
                rel="noopener noreferrer"
                :title="`GitHub issue #${issue}`"
                @click.stop
              >#{{ issue }}</a>
            </template>
            <span
              v-if="created !== null || toolLink !== null"
              class="sent-details small muted"
            >
              <span v-if="created !== null">{{ created }}</span>
              <a
                v-if="toolLink !== null"
                :href="toolLink"
                rel="noopener noreferrer"
                @click.stop
              >open in {{ toolName }}</a>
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
            :class="{ 'eye-pair': figure.length > 1 }"
          >
            <span
              v-for="(value, valueIndex) in figure"
              :key="valueIndex"
              class="figure-value"
            >{{ value }}</span>
          </td>
          <td class="text-cell">
            {{ ceilingWords(entry.submission) }}<span class="tag">{{ cornerMaskWords(entry.submission) }}</span>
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
.sent-details a {
  color: var(--muted);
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
