/**
 * A measure list's logic, apart from its template: its rows sorted by the header the visitor
 * clicked, kept in the visit's state so every list sorts alike, and the header tick box that ticks
 * or unticks every row at once.
 */

import { computed, toRef, toValue, type ComputedRef, type MaybeRefOrGetter, type Ref } from 'vue'
import { sortAfterClick, sortRowsBy, type ListSort } from '../../lib/listSort.ts'
import type { ListedEntry } from '../../lib/storeSchema.ts'
import type { Tool } from '../../lib/submission.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { useCompareState } from '../../state/compareState.ts'
import type { MeasureNaming } from '../../state/localMeasures.ts'
import { createSubmissionRows, submissionColumnsFor, type SubmissionColumn, type SubmissionRow } from './submissionColumns.ts'

export interface SubmissionListOptions {
    readonly tool: MaybeRefOrGetter<Tool>
    readonly entries: MaybeRefOrGetter<readonly ListedEntry[]>
    /** The colour slot of each ticked measure, by issue. */
    readonly slots: MaybeRefOrGetter<ReadonlyMap<number, number>>
    /** Whether every measure colour is taken. */
    readonly full: MaybeRefOrGetter<boolean>
    readonly toggle: (issue: number) => void
}

/** The header tick box's state. */
export interface TickAll {
    readonly checked: boolean
    readonly indeterminate: boolean
    readonly disabled: boolean
    readonly label: string
}

export interface SubmissionList {
    readonly headerColumns: ComputedRef<SubmissionColumn[]>
    readonly sort: Readonly<Ref<ListSort>>
    readonly sortedRows: ComputedRef<readonly SubmissionRow[]>
    readonly sortBy: (column: SubmissionColumn) => void
    readonly tickAll: ComputedRef<TickAll>
    /** Unticks every ticked row, or with none ticked, ticks them from the top until no colour is left. */
    readonly toggleAll: () => void
    /** A row's tick box label, naming the measure it shows. */
    readonly showLabelOf: (naming: MeasureNaming) => string
}

export function useSubmissionList({ tool, entries, slots, full, toggle }: SubmissionListOptions): SubmissionList {
    const compareState = useCompareState()
    const messages = useMessages()
    const words = messages.measureList

    const rowsOf = createSubmissionRows()
    const rows = computed(() => rowsOf(toValue(entries)))
    const headerColumns = computed(() => submissionColumnsFor(toValue(tool), messages))
    const sort = toRef(() => compareState.measureSort)
    const sortedRows = computed(() => sortRowsBy(rows.value, headerColumns.value, sort.value))

    function sortBy(column: SubmissionColumn): void {
        compareState.measureSort = sortAfterClick(sort.value, column)
    }

    const tickedRows = computed(() => sortedRows.value.filter((row) => toValue(slots).has(row.issue)))
    const tickAll = computed(() => {
        const ticked = tickedRows.value.length

        return {
            checked: ticked > 0 && ticked === rows.value.length,
            indeterminate: ticked > 0 && ticked < rows.value.length,
            disabled: ticked === 0 && toValue(full),
            label: ticked > 0 ? words.untickAll : words.tickAll,
        }
    })

    function toggleAll(): void {
        for (const row of tickedRows.value.length > 0 ? tickedRows.value : sortedRows.value) toggle(row.issue)
    }

    const showLabelOf = (naming: MeasureNaming): string => (naming.local ? words.showYours : words.show(naming))

    return { headerColumns, sort, sortedRows, sortBy, tickAll, toggleAll, showLabelOf }
}
