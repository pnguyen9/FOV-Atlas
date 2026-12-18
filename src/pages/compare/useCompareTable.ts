/**
 * The Compare table's logic, apart from its template: the tool's columns the visitor shows, the
 * sort, the headset rows with their colour slots, and the picked measures' rows on top, sorted
 * among themselves. Sorting and showing columns write the compare state, so they outlast the page.
 */

import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import { columnsFor, sortColumnOf, sortRows, toggledColumns, unitWarningsOf, type Column, type CompareRow, type MeasureRow } from '../columns.ts'
import type { CompareColumnId } from '../../lib/compareColumnIds.ts'
import { formatDegrees } from '../../lib/degrees.ts'
import { nextSort, type ListSort } from '../../lib/listSort.ts'
import type { Tool } from '../../lib/submission.ts'
import { aroundValue, type AroundValue } from '../../i18n/sentences.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { slotOf, useCompareState } from '../../state/compareState.ts'

export interface CompareTableOptions {
    readonly tool: MaybeRefOrGetter<Tool>
    readonly rows: MaybeRefOrGetter<readonly CompareRow[]>
    readonly measureRows: MaybeRefOrGetter<readonly MeasureRow[]>
}

export interface HeadsetTableRow {
    readonly row: CompareRow
    /** Undefined while the headset is not ticked. */
    readonly slot: number | undefined
}

export interface PickedTableRow {
    readonly row: MeasureRow
    /** The row header, cut around the headset's name, which links to the headset's page. */
    readonly header: AroundValue
    /** The tick box's label, naming the measure it takes off. */
    readonly stopComparing: string
}

export interface ColumnChip {
    readonly column: Column
    readonly shown: boolean
}

export interface UnitWarningLine {
    readonly headset: string
    readonly text: string
}

export interface CompareTable {
    readonly shownColumns: ComputedRef<Column[]>
    /** Every column of the tool, each with whether the table shows it. */
    readonly columnChips: ComputedRef<ColumnChip[]>
    /** The sort the table shows: a column the tool lacks gives way to the first shown one. */
    readonly shownSort: ComputedRef<ListSort<CompareColumnId>>
    readonly headsetRows: ComputedRef<HeadsetTableRow[]>
    readonly pickedRows: ComputedRef<PickedTableRow[]>
    readonly unitWarnings: ComputedRef<UnitWarningLine[]>
    readonly sortBy: (id: CompareColumnId) => void
    /** The last shown column can't be hidden. */
    readonly toggleColumn: (id: CompareColumnId) => void
}

export function useCompareTable({ tool, rows, measureRows }: CompareTableOptions): CompareTable {
    const compareState = useCompareState()
    const messages = useMessages()
    const words = messages.compare.table

    const columns = computed(() => columnsFor(toValue(tool), messages.compare))
    const shownIds = computed(() => compareState.columns[toValue(tool)])
    const shownColumns = computed(() => columns.value.filter((column) => shownIds.value.includes(column.id)))
    const columnChips = computed(() => columns.value.map((column) => ({ column, shown: shownIds.value.includes(column.id) })))
    const sortColumn = computed(() => sortColumnOf(shownColumns.value, compareState.sort.column))
    const sorted = <Row extends CompareRow>(unsorted: readonly Row[]): Row[] =>
        sortColumn.value === undefined ? [...unsorted] : sortRows(unsorted, sortColumn.value, compareState.sort.descending)
    const sortedRows = computed(() => sorted(toValue(rows)))
    const shownSort = computed(() => ({ column: sortColumn.value?.id ?? null, descending: compareState.sort.descending }))

    const measureHeaderOf = ({ naming }: MeasureRow): AroundValue =>
        aroundValue((headset) =>
            naming.local ? words.measureRowYours({ headset }) : words.measureRow({ headset, sender: naming.sender, issue: naming.issue }),)
    const stopComparingOf = ({ naming }: MeasureRow): string =>
        naming.local ? words.stopComparingYours : words.stopComparing({ sender: naming.sender, issue: naming.issue })
    const pickedRows = computed(() =>
        sorted(toValue(measureRows)).map((row) => ({ row, header: measureHeaderOf(row), stopComparing: stopComparingOf(row) })))

    const headsetRows = computed(() => sortedRows.value.map((row) => ({ row, slot: slotOf(compareState.picks, row.headset) })))

    const unitWarnings = computed(() =>
        unitWarningsOf(sortedRows.value, shownColumns.value).map(({ headset, name, degrees }) => ({
            headset,
            text: words.unitWarning({ name, degrees: formatDegrees(degrees) }),
        })),)

    function sortBy(id: CompareColumnId): void {
        compareState.sort = nextSort(shownSort.value, id, true)
    }

    /** Writes the compare state only when the shown columns change. */
    function toggleColumn(id: CompareColumnId): void {
        const toggled = toggledColumns(
            columns.value.map((column) => column.id),
            shownIds.value,
            id,
        )

        if (toggled !== shownIds.value) compareState.columns[toValue(tool)] = toggled
    }

    return { shownColumns, columnChips, shownSort, headsetRows, pickedRows, unitWarnings, sortBy, toggleColumn }
}
