/**
 * Sorting a table by one of its columns, the visitor's choice made by clicking a column's header.
 * Unsorted, a table keeps its own order.
 */

/** What a column sorts by: a figure, a text, or nothing for a row that lacks it. */
export type SortValue = number | string | undefined

export interface ListSort<Id extends string = string> {
    /** Null keeps the table's own order. */
    readonly column: Id | null
    readonly descending: boolean
}

export const unsorted: ListSort = { column: null, descending: false }

/** Rows ordered by `valueOf`; rows without a value go last either way, and equal rows keep their order. */
export function sortByValue<Row>(rows: readonly Row[], valueOf: (row: Row) => SortValue, descending: boolean): Row[] {
    return [...rows].sort((first, second) => {
        const firstValue = valueOf(first)
        const secondValue = valueOf(second)

        if (firstValue === undefined || secondValue === undefined) return Number(firstValue === undefined) - Number(secondValue === undefined)
        const order =
            typeof firstValue === 'number' && typeof secondValue === 'number'
                ? firstValue - secondValue
                : String(firstValue).localeCompare(String(secondValue))

        return descending ? -order : order
    })
}

/**
 * The sort after a click on `column`'s header: the sorted column turns around, and another starts
 * in its own first direction, largest first for figures and A to Z for words.
 */
export const nextSort = <Id extends string>(current: ListSort<Id>, column: Id, startsDescending: boolean): ListSort<Id> =>
    current.column === column ? { column, descending: !current.descending } : { column, descending: startsDescending }

/** The direction `column` is sorted in, for its header's `aria-sort`; undefined while another column sorts. */
export const sortDirectionOf = (current: ListSort, column: string): 'ascending' | 'descending' | undefined => {
    if (current.column !== column) return undefined
    return current.descending ? 'descending' : 'ascending'
}

/** The arrow after a sorted column's header. */
export const sortMarkOf = (current: ListSort, column: string): string => {
    if (current.column !== column) return ''
    return current.descending ? ' ▾' : ' ▴'
}

/** A column a table can be sorted by. */
export interface SortableColumn<Row> {
    readonly id: string
    /** Words, left-aligned and sorted A to Z first; figures sort largest first. */
    readonly words: boolean
    readonly value: (row: Row) => SortValue
}

/** The rows in the visitor's order; a column the table lacks keeps the table's own order. */
export function sortRowsBy<Row>(rows: readonly Row[], columns: readonly SortableColumn<Row>[], sort: ListSort): readonly Row[] {
    const column = columns.find((candidate) => candidate.id === sort.column)

    return column === undefined ? rows : sortByValue(rows, column.value, sort.descending)
}

/** The sort after a click on `column`'s header: figures start largest first, words A to Z. */
export const sortAfterClick = (sort: ListSort, column: Pick<SortableColumn<never>, 'id' | 'words'>): ListSort => nextSort(sort, column.id, !column.words)
