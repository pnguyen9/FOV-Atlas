/**
 * The Contributor page's logic, apart from its template: one person's measures, loaded by GitHub
 * login, in one table per measuring tool, through the page's own soft filters and in the order the
 * visitor picks by clicking a column's header. Each table counts and sorts its own tool's measures
 * only. A row with details shows them on demand (`rowDetails.ts`).
 */

import { computed, shallowRef, toRef, type ComputedRef, type Ref, type ShallowRef } from 'vue'
import { contributorGroupsOf, type ContributorColumn, type ContributorGroup } from './contributorGroups.ts'
import { createRowDetails, type RowDetails } from './rowDetails.ts'
import { useKeyedLoad } from '../keyedLoad.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { filtersActive, submissionMatches, type FilterChoices, type FilterCounts } from '../../lib/fovStats.ts'
import { sortAfterClick, sortRowsBy, type ListSort } from '../../lib/listSort.ts'
import type { Loaded } from '../../lib/publishedFiles.ts'
import type { ContributorEntry } from '../../lib/siteData.ts'
import { toolNameOf } from '../../lib/submission.ts'
import { useContributorState } from '../../state/contributorState.ts'
import { useDataSource } from '../../state/dataSource.ts'

export interface ContributorPresenterOptions {
    readonly login: () => string
}

/** One tool's table as the page shows it: its rows are the measures passing the filters, in the visitor's order. */
export interface ContributorTable extends ContributorGroup {
    /** How many of the tool's measures pass the filters. */
    readonly counts: FilterCounts
}

export interface ContributorPresenter {
    /** Null while loading. */
    readonly loaded: Readonly<ShallowRef<Loaded<ContributorEntry[]> | null>>
    /** GitHub's own spelling of the login, which the address may write in another case. */
    readonly name: ComputedRef<string>
    /** Whether the person's measures have loaded and there are none. */
    readonly none: ComputedRef<boolean>
    /** One table per tool the person measured with, even when the filters hide all its rows. */
    readonly tables: ComputedRef<ContributorTable[]>
    readonly filters: Ref<FilterChoices>
    /** Whether a filter may be hiding measures. */
    readonly filtering: ComputedRef<boolean>
    /** Whether the person has measures and the filters hide every one. */
    readonly allHidden: ComputedRef<boolean>
    readonly sort: Readonly<Ref<ListSort>>
    /** Sorts every table by `column`, or turns its order around when it already sorts them. */
    readonly sortBy: (column: ContributorColumn) => void
    /** Which rows show their details. */
    readonly details: RowDetails
}

export function useContributorPresenter({ login }: ContributorPresenterOptions): ContributorPresenter {
    const { loadContributorEntries } = useDataSource()
    const contributorState = useContributorState()
    const messages = useMessages()

    const loaded = shallowRef<Loaded<ContributorEntry[]> | null>(null)

    useKeyedLoad({
        key: login,
        load: loadContributorEntries,
        onWanted: () => {
            loaded.value = null
        },
        onLoaded: (answer) => {
            loaded.value = answer
        },
    })

    const entries = computed(() => (loaded.value?.ok === true ? loaded.value.value : []))
    const name = computed(() => entries.value[0]?.entry.author ?? login())
    const groups = computed(() => contributorGroupsOf(entries.value, messages))
    const none = computed(() => loaded.value?.ok === true && groups.value.length === 0)

    const filters = toRef(contributorState, 'filters')
    const filtering = computed(() => filtersActive(contributorState.filters))
    const sort = toRef(() => contributorState.sort)

    const filtered = computed(() =>
        groups.value.map(({ tool, columns, rows }): ContributorTable => {
            const matching = rows.filter((row) => submissionMatches(row.submission, contributorState.filters))

            return { tool, columns, rows: matching, counts: { matching: matching.length, total: rows.length, toolName: toolNameOf(tool) } }
        }),)
    const tables = computed(() => filtered.value.map((table): ContributorTable => ({
        ...table,
        rows: sortRowsBy(table.rows, table.columns, contributorState.sort),
    })))
    const allHidden = computed(() => tables.value.length > 0 && tables.value.every((table) => table.rows.length === 0))

    function sortBy(column: ContributorColumn): void {
        contributorState.sort = sortAfterClick(contributorState.sort, column)
    }

    return { loaded, name, none, tables, filters, filtering, allHidden, sort, sortBy, details: createRowDetails() }
}
