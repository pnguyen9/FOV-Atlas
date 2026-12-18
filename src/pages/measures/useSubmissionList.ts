/**
 * A measure list's logic, apart from its template: its rows sorted by the header the visitor
 * clicked, kept in the visit's state so every list sorts alike, and the header tick box that ticks
 * or unticks every row at once.
 */

import { computed, type ComputedRef } from 'vue'
import { sortAfterClick, sortRowsBy, type ListSort } from '../../lib/listSort.ts'
import type { ListedEntry } from '../../lib/storeSchema.ts'
import type { Tool } from '../../lib/submission.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { useCompareState } from '../../state/compareState.ts'
import type { MeasureNaming } from '../../state/localMeasures.ts'
import { createSubmissionRows, submissionColumnsFor, type SubmissionColumn, type SubmissionRow } from './submissionColumns.ts'

export interface SubmissionListOptions {
    readonly tool: () => Tool
    readonly entries: () => readonly ListedEntry[]
    /** The colour slot of each ticked measure, by issue. */
    readonly slots: () => ReadonlyMap<number, number>
    /** Whether every measure colour is taken. */
    readonly full: () => boolean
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
    readonly sort: ComputedRef<ListSort>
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
    const rows = computed(() => rowsOf(entries()))
    const headerColumns = computed(() => submissionColumnsFor(tool(), messages))
    const sort = computed(() => compareState.measureSort)
    const sortedRows = computed(() => sortRowsBy(rows.value, headerColumns.value, compareState.measureSort))

    function sortBy(column: SubmissionColumn): void {
        compareState.measureSort = sortAfterClick(compareState.measureSort, column)
    }

    const tickedRows = computed(() => sortedRows.value.filter((row) => slots().has(row.issue)))
    const tickAll = computed(() => {
        const ticked = tickedRows.value.length

        return {
            checked: ticked > 0 && ticked === rows.value.length,
            indeterminate: ticked > 0 && ticked < rows.value.length,
            disabled: ticked === 0 && full(),
            label: ticked > 0 ? words.untickAll : words.tickAll,
        }
    })

    function toggleAll(): void {
        for (const row of tickedRows.value.length > 0 ? tickedRows.value : sortedRows.value) toggle(row.issue)
    }

    const showLabelOf = (naming: MeasureNaming): string => (naming.local ? words.showYours : words.show(naming))

    return { headerColumns, sort, sortedRows, sortBy, tickAll, toggleAll, showLabelOf }
}
