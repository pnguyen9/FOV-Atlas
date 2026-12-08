<script setup lang="ts">
/**
 * Every published measure of one person, by GitHub login, grouped by measuring tool: someone whose
 * measures match a person's on one headset can see what that person measured on others. Each
 * headset opens with the measure ticked.
 */
import { computed, shallowRef, watch } from 'vue'
import { headsetName } from '../components/measureLabels.ts'
import { wordsFor } from '../i18n/messages.ts'
import { routeHref } from '../lib/hashRoute.ts'
import type { Loaded } from '../lib/publishedFiles.ts'
import type { ContributorEntry } from '../lib/siteData.ts'
import { toolNameOf, tools } from '../lib/submission.ts'
import { tuningOf } from '../lib/storeSchema.ts'
import { useMessages } from '../i18n/useMessages.ts'
import { useDataSource } from '../state/dataSource.ts'
import { measureListCells, measureListColumnsFor } from './compare/columns.ts'
import IssueLink from './measures/IssueLink.vue'
import { sentDetailsOf } from './measures/sentDetails.ts'
import ToolResultLink from './measures/ToolResultLink.vue'

const props = defineProps<{ readonly login: string }>()

const { loadContributorEntries } = useDataSource()
const messages = useMessages()
const words = messages.contributor

/** Null while loading. */
const loaded = shallowRef<Loaded<ContributorEntry[]> | null>(null)

watch(
  () => props.login,
  async (login) => {
    loaded.value = null
    const answer = await loadContributorEntries(login)
    if (login === props.login) loaded.value = answer
  },
  { immediate: true },
)

const entries = computed(() => (loaded.value?.ok === true ? loaded.value.value : []))

/** GitHub's own spelling of the login, which the address may write in another case. */
const name = computed(() => entries.value[0]?.entry.author ?? props.login)

const groups = computed(() =>
  tools
    .map((tool) => ({
      tool,
      columns: measureListColumnsFor(tool, messages.measureList),
      rows: entries.value
        .filter((listed) => listed.tool === tool)
        .map(({ issue, headset, entry }) => {
          const { created, toolLink } = sentDetailsOf(entry)
          return {
            issue,
            headset: headsetName({ headset }),
            href: routeHref({ page: 'headset', headset, measure: { tool, issue } }),
            figures: measureListCells(entry.submission),
            tuning: wordsFor(messages.measureLabels.tunings, tuningOf(entry.submission)),
            created: created ?? '—',
            toolLink,
          }
        }),
    }))
    .filter((group) => group.rows.length > 0),
)
</script>

<template>
  <div>
    <p>
      <a :href="routeHref({ page: 'compare', view: 'table' })">{{ words.back }}</a>
    </p>
    <h1>{{ name }}</h1>
    <p
      v-if="loaded === null"
      class="muted"
    >
      {{ words.loading }}
    </p>
    <p
      v-else-if="!loaded.ok"
      class="problem"
    >
      {{ words.failed }}
    </p>
    <p v-else-if="groups.length === 0">
      {{ words.none }}
    </p>
    <template v-else>
      <p class="muted">
        {{ words.intro({ name }) }}
      </p>
      <section
        v-for="group in groups"
        :key="group.tool"
        :aria-labelledby="`tool-${group.tool}`"
      >
        <h2 :id="`tool-${group.tool}`">
          {{ toolNameOf(group.tool) }}
        </h2>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th
                  class="text-cell"
                  scope="col"
                >
                  {{ words.columns.headset }}
                </th>
                <th
                  v-for="column in group.columns"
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
                  {{ words.columns.tuning }}
                </th>
                <th
                  class="text-cell"
                  scope="col"
                >
                  {{ words.columns.sent }}
                </th>
                <th
                  class="text-cell"
                  scope="col"
                >
                  {{ words.columns.issue }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in group.rows"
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
                <td class="text-cell">
                  {{ row.created }}
                </td>
                <td class="text-cell">
                  <IssueLink :issue="row.issue" />
                  <ToolResultLink
                    v-if="row.toolLink !== null"
                    class="small"
                    :href="row.toolLink"
                    :tool="group.tool"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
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
