<script setup lang="ts">
/**
 * Every published measure of one person, by GitHub login, grouped by measuring tool: someone whose
 * measures match a person's on one headset can see what that person measured on others. Each
 * headset opens with the measure ticked.
 */
import { computed, shallowRef, watch } from 'vue'
import { headsetName, tuningLabelOf } from '../components/measureLabels.ts'
import { routeHref } from '../lib/hashRoute.ts'
import { issueUrl } from '../lib/issueForm.ts'
import { loadContributorEntries, type ContributorEntry, type Loaded } from '../lib/siteData.ts'
import { toolNameOf, tools } from '../lib/submission.ts'
import { issueDateOf, tuningOf } from '../lib/submissionStore.ts'
import { toolResultLinkOf } from '../lib/toolLink.ts'
import { measureListCells, measureListColumnsFor } from './compare/columns.ts'

const props = defineProps<{ readonly login: string }>()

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
      columns: measureListColumnsFor(tool),
      rows: entries.value
        .filter((listed) => listed.tool === tool)
        .map(({ issue, headset, entry }) => ({
          issue,
          headset: headsetName({ headset }),
          href: routeHref({ page: 'headset', headset, measure: { tool, issue } }),
          figures: measureListCells(entry.submission),
          tuning: tuningLabelOf(tuningOf(entry.submission)),
          created: entry.created === undefined ? '—' : issueDateOf(entry.created),
          toolLink: toolResultLinkOf(entry.submission),
        })),
    }))
    .filter((group) => group.rows.length > 0),
)
</script>

<template>
  <div>
    <p>
      <a :href="routeHref({ page: 'compare', view: 'table', measure: null })">← Compare</a>
    </p>
    <h1>{{ name }}</h1>
    <p
      v-if="loaded === null"
      class="muted"
    >
      Loading the measures…
    </p>
    <p
      v-else-if="!loaded.ok"
      class="problem"
    >
      The measures couldn't be loaded. Try again in a moment.
    </p>
    <p v-else-if="groups.length === 0">
      No measures from this person.
    </p>
    <template v-else>
      <p class="muted">
        Every measure {{ name }} sent, by measuring tool. A headset opens with the measure ticked on its radar.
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
                  Headset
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
                  Tuning
                </th>
                <th
                  class="text-cell"
                  scope="col"
                >
                  Sent
                </th>
                <th
                  class="text-cell"
                  scope="col"
                >
                  Issue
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
                  {{ figure.join(' ') }}
                </td>
                <td class="text-cell">
                  {{ row.tuning }}
                </td>
                <td class="text-cell">
                  {{ row.created }}
                </td>
                <td class="text-cell">
                  <a
                    :href="issueUrl(row.issue)"
                    rel="noopener noreferrer"
                    :title="`GitHub issue #${row.issue}`"
                  >#{{ row.issue }}</a>
                  <a
                    v-if="row.toolLink !== null"
                    class="tool-link small"
                    :href="row.toolLink"
                    rel="noopener noreferrer"
                  >open in {{ toolNameOf(group.tool) }}</a>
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
  color: var(--muted);
}
</style>
