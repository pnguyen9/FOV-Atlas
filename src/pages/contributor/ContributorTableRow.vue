<script setup lang="ts">
/**
 * One measure in a contributor's tool table, and the row below it holding the measure's free text.
 * An info button beside the headset shows that row; the page decides when, from the button's
 * events (`rowDetails.ts`), and says whether it is open.
 */
import type { ContributorRow } from './contributorGroups.ts'
import AttributeCells from '../measures/AttributeCells.vue'
import FigureCells from '../measures/FigureCells.vue'
import IssueLink from '../measures/IssueLink.vue'
import RenderedCell from '../measures/RenderedCell.vue'
import ToolResultLink from '../measures/ToolResultLink.vue'
import { useMessages } from '../../i18n/useMessages.ts'
import { missingValue } from '../../lib/degrees.ts'
import type { Tool } from '../../lib/submission.ts'

defineProps<{
    readonly row: ContributorRow
    readonly tool: Tool
    /** How many columns the details row spans. */
    readonly columnCount: number
    /** Whether the details row shows. */
    readonly open: boolean
}>()
const emit = defineEmits<{
    toggle: []
    pointAt: [pointerType: string]
    leave: [pointerType: string]
    close: []
}>()

const words = useMessages().contributor

const detailsIdOf = (issue: number): string => `measure-details-${String(issue)}`
</script>

<template>
    <tr>
        <td class="text-cell">
            <a :href="row.href">{{ row.headset }}</a>
            <button
                v-if="row.details.length > 0"
                type="button"
                class="info-button"
                :aria-label="words.details.show({ headset: row.headset, issue: row.issue })"
                :aria-expanded="open"
                :aria-controls="detailsIdOf(row.issue)"
                @click="emit('toggle')"
                @pointerenter="emit('pointAt', $event.pointerType)"
                @pointerleave="emit('leave', $event.pointerType)"
                @keydown.esc="emit('close')"
            >
                <svg
                    viewBox="0 0 16 16"
                    aria-hidden="true"
                >
                    <circle
                        cx="8"
                        cy="8"
                        r="7"
                    />
                    <path d="M8 7v4.5M8 4.5v0.2" />
                </svg>
            </button>
        </td>
        <AttributeCells
            :submission="row.submission"
            :tuning-details="false"
        />
        <FigureCells :figures="row.figures" />
        <RenderedCell :submission="row.submission" />
        <td>{{ row.created ?? missingValue }}</td>
        <td>
            <IssueLink :issue="row.issue" />
            <ToolResultLink
                v-if="row.toolLink !== null"
                class="small"
                :href="row.toolLink"
                :tool="tool"
            />
        </td>
    </tr>
    <tr
        v-if="row.details.length > 0"
        :id="detailsIdOf(row.issue)"
        class="details-row"
        :hidden="!open"
    >
        <td
            class="text-cell"
            :colspan="columnCount"
        >
            <dl>
                <div
                    v-for="detail in row.details"
                    :key="detail.field"
                >
                    <dt>{{ detail.label }}</dt>
                    <dd>{{ detail.text }}</dd>
                </div>
            </dl>
        </td>
    </tr>
</template>

<style scoped>
.tool-link {
  margin-left: 0.6em;
}
.info-button {
  margin-left: 0.4em;
  padding: 2px;
  border: 0;
  border-radius: 50%;
  background: none;
  color: var(--accent);
  line-height: 0;
  vertical-align: middle;
  cursor: pointer;
}
.info-button[aria-expanded='true'] {
  background: var(--accent-soft);
}
.info-button svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentcolor;
  stroke-width: 1.6;
  stroke-linecap: round;
}
.details-row td {
  background: var(--surface-2);
}
/* A closed details row stays in the table for its button's aria-controls, so the row above it ends the table. */
tbody tr:nth-last-child(2):has(+ .details-row[hidden]) td {
  border-bottom: 0;
}
/* The details are free text people write about their measures, so they wrap within the table's width. */
.details-row dl {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 4px 12px;
  margin: 0;
  max-width: 60em;
}
.details-row dl div {
  display: contents;
}
.details-row dt {
  color: var(--muted);
  font-weight: 600;
}
.details-row dd {
  margin: 0;
  overflow-wrap: anywhere;
}
</style>
