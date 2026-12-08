<script setup lang="ts">
/**
 * Every published measure of one person, by GitHub login, grouped by measuring tool: someone whose
 * measures match a person's on one headset can see what that person measured on others. Each
 * headset opens with the measure ticked. The page's own soft filters and header sort apply to
 * every tool's table; its logic is in `useContributorPresenter`.
 */
import { routeHref } from '../lib/hashRoute.ts'
import { toolNameOf } from '../lib/submission.ts'
import { useMessages } from '../i18n/useMessages.ts'
import DataIndexState from '../components/DataIndexState.vue'
import FilterPanel from '../components/FilterPanel.vue'
import MatchCount from '../components/MatchCount.vue'
import SortableHeader from '../components/SortableHeader.vue'
import { useContributorPresenter } from './contributor/useContributorPresenter.ts'
import IssueLink from './measures/IssueLink.vue'
import ToolResultLink from './measures/ToolResultLink.vue'

const props = defineProps<{ readonly login: string }>()

const messages = useMessages()
const words = messages.contributor

const { loaded, name, none, tables, filters, filtering, allHidden, sort, sortBy } = useContributorPresenter({ login: () => props.login })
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
                  <table class="data-table">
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
                      <tr
                        v-for="row in table.rows"
                        :key="row.issue"
                      >
                        <td class="text-cell">
                          <a :href="row.href">{{ row.headset }}</a>
                        </td>
                        <td
                          v-for="(figure, figureIndex) in row.figures"
                          :key="figureIndex"
                        >
                          {{ figure.parts.join(' ') }}
                        </td>
                        <td class="text-cell">
                          {{ row.tuning }}
                        </td>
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
</style>
