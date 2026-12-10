<script setup lang="ts">
/**
 * Every published measure of one person, by GitHub login, grouped by measuring tool: someone whose
 * measures match a person's on one headset can see what that person measured on others. Each
 * headset opens with the measure ticked. The page's own soft filters and header sort apply to
 * every tool's table. A row with free text has an info button beside its headset, which shows the
 * text in a row below, on hover or on press. The filters sit above the tables, which have many
 * columns, so each table has the page's whole width. Its logic is in `useContributorPresenter`.
 */
import { routeHref } from '../lib/hashRoute.ts'
import { toolNameOf } from '../lib/submission.ts'
import { useMessages } from '../i18n/useMessages.ts'
import DataIndexState from '../components/DataIndexState.vue'
import FilterPanel from '../components/FilterPanel.vue'
import MatchCount from '../components/MatchCount.vue'
import SortableHeader from '../components/SortableHeader.vue'
import ContributorTableRow from './contributor/ContributorTableRow.vue'
import { useContributorPresenter } from './contributor/useContributorPresenter.ts'

const props = defineProps<{ readonly login: string }>()

const messages = useMessages()
const words = messages.contributor

const { loaded, name, none, tables, filters, filtering, allHidden, sort, sortBy, details } = useContributorPresenter({ login: () => props.login })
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
            <FilterPanel
                v-model:filters="filters"
                class="above-tables"
            />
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
                                    <ContributorTableRow
                                        v-for="row in table.rows"
                                        :key="row.issue"
                                        :row="row"
                                        :tool="table.tool"
                                        :column-count="table.columns.length"
                                        :open="details.isOpen(row.issue)"
                                        @toggle="details.toggle(row.issue)"
                                        @point-at="(pointerType) => details.pointAt(row.issue, pointerType)"
                                        @leave="(pointerType) => details.leave(row.issue, pointerType)"
                                        @close="details.close(row.issue)"
                                    />
                                </tbody>
                            </table>
                        </div>
                    </template>
                </section>
            </template>
        </template>
    </div>
</template>

<style scoped>
section + section {
  margin-top: 24px;
}
.above-tables {
  margin-bottom: 24px;
}
</style>
