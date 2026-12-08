<script setup lang="ts">
/**
 * Every published measure of one person, by GitHub login, grouped by measuring tool: someone whose
 * measures match a person's on one headset can see what that person measured on others. Each
 * headset opens with the measure ticked. The page's own soft filters and header sort apply to
 * every tool's table. A row with free text has an info button beside its headset, which shows the
 * text in a row below, on hover or on press. Its logic is in `useContributorPresenter`.
 */
import { routeHref } from '../lib/hashRoute.ts'
import { toolNameOf } from '../lib/submission.ts'
import { useMessages } from '../i18n/useMessages.ts'
import DataIndexState from '../components/DataIndexState.vue'
import FilterPanel from '../components/FilterPanel.vue'
import MatchCount from '../components/MatchCount.vue'
import SortableHeader from '../components/SortableHeader.vue'
import { useContributorPresenter } from './contributor/useContributorPresenter.ts'
import AttributeCells from './measures/AttributeCells.vue'
import FigureCells from './measures/FigureCells.vue'
import IssueLink from './measures/IssueLink.vue'
import RenderedCell from './measures/RenderedCell.vue'
import ToolResultLink from './measures/ToolResultLink.vue'

const props = defineProps<{ readonly login: string }>()

const messages = useMessages()
const words = messages.contributor

const { loaded, name, none, tables, filters, filtering, allHidden, sort, sortBy, details } = useContributorPresenter({ login: () => props.login })

const detailsIdOf = (issue: number): string => `measure-details-${String(issue)}`
</script>

<template>
  <div>
    <p>
      <a :href="routeHref({ page: 'compare', view: 'table' })">{{ messages.backLink.compare }}</a>
    </p>
    <h1>{{ name }}</h1>
    <DataIndexState :loaded="loaded" />
    <p v-if="none">
      {{ words.none }}
    </p>
    <template v-else-if="tables.length > 0">
      <p class="muted">
        {{ words.intro({ name }) }}
      </p>
      <div class="side-layout">
        <div>
          <FilterPanel v-model:filters="filters" />
        </div>
        <div>
          <p
            v-if="allHidden"
            class="card empty"
          >
            {{ words.noMatch }}
          </p>
          <template v-else>
            <section
              v-for="table in tables"
              :key="table.tool"
              :aria-labelledby="`tool-${table.tool}`"
            >
              <h2 :id="`tool-${table.tool}`">
                {{ toolNameOf(table.tool) }}
              </h2>
              <p
                v-if="table.rows.length === 0"
                class="muted"
              >
                {{ words.toolNoMatch }}
              </p>
              <template v-else>
                <MatchCount
                  v-if="filtering"
                  :counts="table.counts"
                />
                <div class="table-wrap">
                  <table class="data-table measures-table">
                    <thead>
                      <tr>
                        <SortableHeader
                          v-for="column in table.columns"
                          :key="column.id"
                          :column="column"
                          :sort="sort"
                          @sort="sortBy(column)"
                        />
                      </tr>
                    </thead>
                    <tbody>
                      <template
                        v-for="row in table.rows"
                        :key="row.issue"
                      >
                        <tr>
                          <td class="text-cell">
                            <a :href="row.href">{{ row.headset }}</a>
                            <button
                              v-if="row.details.length > 0"
                              type="button"
                              class="info-button"
                              :aria-label="words.details.show({ headset: row.headset, issue: row.issue })"
                              :aria-expanded="details.isOpen(row.issue)"
                              :aria-controls="detailsIdOf(row.issue)"
                              @click="details.toggle(row.issue)"
                              @pointerenter="details.pointAt(row.issue, $event.pointerType)"
                              @pointerleave="details.leave(row.issue, $event.pointerType)"
                              @keydown.esc="details.close(row.issue)"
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
                          <td>{{ row.created ?? '—' }}</td>
                          <td>
                            <IssueLink :issue="row.issue" />
                            <ToolResultLink
                              v-if="row.toolLink !== null"
                              class="small"
                              :href="row.toolLink"
                              :tool="table.tool"
                            />
                          </td>
                        </tr>
                        <tr
                          v-if="row.details.length > 0"
                          :id="detailsIdOf(row.issue)"
                          class="details-row"
                          :hidden="!details.isOpen(row.issue)"
                        >
                          <td
                            class="text-cell"
                            :colspan="table.columns.length"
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
                    </tbody>
                  </table>
                </div>
              </template>
            </section>
          </template>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
section + section {
  margin-top: 24px;
}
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
