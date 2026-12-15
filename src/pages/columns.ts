/**
 * The figure columns of the Compare table, the headset page and the measure lists: one tool's
 * figures per headset or per measure. Each tool has its own set, because each starts its angles
 * from its own point: VR Headset Picker's figures are per eye, and only the tools that carry the
 * rendered field of view of the measurers' own headsets have rendered columns. FOV Atlas,
 * VR Headset Picker and TestHMD also get the model's averaged rendered field of view
 * (`renderedAverage.ts`) as a reference, in each tool's own terms; WIMFOV has its own standard.
 */

import { formatDegrees } from '../lib/degrees.ts'
import { sortByValue, type SortableColumn } from '../lib/listSort.ts'
import { figuresOfMeasure, type Figures, type Summary } from '../lib/fovStats.ts'
import { eyePairFigures, leadingFigureOf, type EyePair } from '../lib/measureRanking.ts'
import { renderedMean, unitDifference, type RenderedAverage, type RenderedValueName } from '../lib/renderedAverage.ts'
import { angleOriginOf, type Submission, type Tool } from '../lib/submission.ts'
import type { FigureName } from '../lib/figures.ts'
import type { MeasureNaming } from '../state/localMeasures.ts'
import { withArea, type CompareColumnId } from '../lib/compareColumnIds.ts'
import { wordsFor, type Messages } from '../i18n/messages.ts'

export interface CompareRow {
    /** The headset id, or the issue of a picked measure. */
    readonly key: string
    readonly headset: string
    readonly name: string
    /** Null when the headset's figures couldn't be loaded. */
    readonly figures: Figures | null
    /** All of the headset's measures with this tool, filters aside. */
    readonly total: number
    /** The model's averaged rendered field of view; null or left out when it has none. */
    readonly averaged?: RenderedAverage | null
}

/** One measure ticked to stand for its headset, with its own figures. */
export interface MeasureRow extends CompareRow {
    readonly issue: number
    readonly naming: MeasureNaming
    readonly slot: number
}

/** A column's figure: what it sorts by and what its cells show, before any words. */
export interface FigureColumn {
    readonly id: CompareColumnId
    readonly unit: '°' | '%' | ''
    /** What the column sorts by. */
    readonly value: (row: CompareRow) => number | undefined
    /** The cell's text, when it shows more than `value`. */
    readonly display?: (row: CompareRow) => string
    /** The left and right eye's figures of a column showing both in one cell. */
    readonly pair?: readonly [FigureColumn['value'], FigureColumn['value']]
}

/** The header of a column and what it says on hover. */
interface ColumnWords {
    readonly label: string
    readonly title: string
}

export interface Column extends FigureColumn, ColumnWords {}

const summaryOf = (row: CompareRow, figure: FigureName): Summary | undefined =>
    new Map(Object.entries(row.figures?.summaries ?? {})).get(figure)

type Statistic = (summary: Summary) => number
const highest: Statistic = (summary) => summary.highest
const mean: Statistic = (summary) => summary.mean
const sigma: Statistic = (summary) => summary.sigma

const summaryValue =
    (figure: FigureName, statistic: Statistic) =>
        (row: CompareRow): number | undefined => {
            const summary = summaryOf(row, figure)

            return summary === undefined ? undefined : statistic(summary)
        }

/** The figure a row's highest measure, the one the radar draws, was chosen by (see `leadingFigureOf`). */
export function leadingFigureOfRow(tool: Tool, row: CompareRow): number | undefined {
    const highestMeasure = row.figures?.sources.get('highest')

    return highestMeasure === undefined ? undefined : leadingFigureOf(tool, highestMeasure)
}

/** A gap between a measure and what its own headset draws: its "past rendered" turned around. */
const turnedAround =
    (value: FigureColumn['value']): FigureColumn['value'] =>
        (row) => {
            const past = value(row)

            return past === undefined ? undefined : -past
        }

const figureColumn = (id: CompareColumnId, value: FigureColumn['value'], unit: FigureColumn['unit'] = '°'): FigureColumn => ({ id, unit, value })

const averagedValue =
    (name: RenderedValueName) =>
        (row: CompareRow): number | undefined =>
            renderedMean(row.averaged, name)
/** The model's average minus the measured figure: above zero while the measure stays inside it. */
const averagedGap =
    (name: RenderedValueName, measured: FigureColumn['value']) =>
        (row: CompareRow): number | undefined => {
            const average = renderedMean(row.averaged, name)
            const value = measured(row)

            return average === undefined || value === undefined ? undefined : average - value
        }

/**
 * Both eyes' figure in one cell, left then right, which keeps per-eye tables narrow. It sorts by
 * the mean of the two, or by the one present.
 */
function eyePairColumn(id: CompareColumnId, left: FigureColumn['value'], right: FigureColumn['value']): FigureColumn {
    return {
        id,
        unit: '°',
        value: (row) => {
            const present = [left(row), right(row)].filter((value) => value !== undefined)

            return present.length === 0 ? undefined : present.reduce((total, value) => total + value, 0) / present.length
        },
        display: (row) => {
            const [leftValue, rightValue] = [left(row), right(row)]

            return leftValue === undefined && rightValue === undefined ? '—' : `${formatDegrees(leftValue)} / ${formatDegrees(rightValue)}`
        },
        pair: [left, right],
    }
}

/**
 * A pair column whose two figures both come from one measure, the one leading the pair's ranking
 * (see `measureRanking.ts`). `cellOf` turns each eye's figure into what the cell shows.
 */
function measurePairColumn(
    id: CompareColumnId,
    pair: EyePair,
    cellOf: (figure: FigureColumn['value'], eye: 'left' | 'right') => FigureColumn['value'] = (figure) => figure,
): FigureColumn {
    const [left, right] = eyePairFigures(pair)
    const figureOf =
        (name: FigureName): FigureColumn['value'] =>
            (row) =>
                row.figures?.sources.get(pair)?.get(name)

    return eyePairColumn(id, cellOf(figureOf(left), 'left'), cellOf(figureOf(right), 'right'))
}

const allColumns: readonly FigureColumn[] = [
    figureColumn('area', (row) => row.figures?.sources.get('highest')?.get('area'), '%'),
    figureColumn('highestHorizontal', summaryValue('horizontal', highest)),
    figureColumn('highestVertical', summaryValue('vertical', highest)),
    measurePairColumn('highestWidth', 'width'),
    measurePairColumn('highestHeight', 'height'),
    figureColumn('diagonal', (row) => row.figures?.diagonal),
    figureColumn('highestOverlap', summaryValue('overlap', highest)),
    figureColumn('overlapShare', (row) => row.figures?.overlapShare, '%'),
    figureColumn('overlapArea', summaryValue('overlapArea', highest), '%'),
    figureColumn('count', (row) => row.figures?.count, ''),
    figureColumn('meanHorizontal', summaryValue('horizontal', mean)),
    figureColumn('sigmaHorizontal', summaryValue('horizontal', sigma)),
    figureColumn('meanVertical', summaryValue('vertical', mean)),
    figureColumn('sigmaVertical', summaryValue('vertical', sigma)),
    figureColumn('meanOverlap', summaryValue('overlap', mean)),
    figureColumn('sigmaOverlap', summaryValue('overlap', sigma)),
    eyePairColumn('meanWidth', summaryValue('leftWidth', mean), summaryValue('rightWidth', mean)),
    eyePairColumn('meanHeight', summaryValue('leftHeight', mean), summaryValue('rightHeight', mean)),
    figureColumn('renderedHorizontal', summaryValue('renderedHorizontal', highest)),
    figureColumn('renderedGap', turnedAround(summaryValue('horizontalPastRendered', highest))),
    measurePairColumn('renderedWidth', 'renderedWidth'),
    measurePairColumn('renderedHeight', 'renderedHeight'),
    measurePairColumn('widthGap', 'widthPastRendered', turnedAround),
    measurePairColumn('heightGap', 'heightPastRendered', turnedAround),
    figureColumn('linkOverlap', summaryValue('renderedOverlap', highest)),
    figureColumn('averagedHorizontal', averagedValue('horizontal')),
    figureColumn('averagedGap', averagedGap('horizontal', summaryValue('horizontal', highest))),
    eyePairColumn('averagedWidth', averagedValue('leftWidth'), averagedValue('rightWidth')),
    eyePairColumn('averagedHeight', averagedValue('leftHeight'), averagedValue('rightHeight')),
    measurePairColumn('averagedWidthGap', 'width', (figure, eye) => averagedGap(eye === 'left' ? 'leftWidth' : 'rightWidth', figure)),
    measurePairColumn('averagedHeightGap', 'height', (figure, eye) => averagedGap(eye === 'left' ? 'leftHeight' : 'rightHeight', figure)),
]

const bothEyeColumns: readonly CompareColumnId[] = [
    'highestHorizontal',
    'highestVertical',
    'diagonal',
    'highestOverlap',
    'overlapShare',
    'count',
    'meanHorizontal',
    'sigmaHorizontal',
    'meanVertical',
    'sigmaVertical',
    'meanOverlap',
    'sigmaOverlap',
]

/** The columns each tool's figures can fill; `compareColumnIds.ts` says which it shows first. */
const toolColumns: ReadonlyMap<Tool, readonly CompareColumnId[]> = new Map([
    ['atlas', [...bothEyeColumns, 'renderedHorizontal', 'renderedGap', 'averagedHorizontal', 'averagedGap']],
    [
        'vrhp',
        [
            'highestWidth',
            'highestHeight',
            'highestHorizontal',
            'highestVertical',
            'diagonal',
            'count',
            'meanWidth',
            'meanHeight',
            'meanHorizontal',
            'meanVertical',
            'renderedWidth',
            'renderedHeight',
            'widthGap',
            'heightGap',
            'renderedHorizontal',
            'linkOverlap',
            'averagedWidth',
            'averagedHeight',
            'averagedWidthGap',
            'averagedHeightGap',
        ],
    ],
    ['wimfov', bothEyeColumns],
    [
        'testhmd',
        [
            'highestHorizontal',
            'highestVertical',
            'count',
            'meanHorizontal',
            'sigmaHorizontal',
            'meanVertical',
            'sigmaVertical',
            'averagedHorizontal',
            'averagedGap',
        ],
    ],
])

/**
 * The columns whose figure means something of VR Headset Picker's own, which carry its own words
 * (`compare.vrhpColumns`): one its link gives, its diagonal, one corner of each eye, and its
 * horizontal, short on a headset that turns each eye's picture outward.
 */
export type VrhpColumnId = Extract<CompareColumnId, 'renderedHorizontal' | 'diagonal' | 'highestHorizontal' | 'meanHorizontal'>
const ownWordIds: ReadonlyMap<Tool, readonly VrhpColumnId[]> = new Map([['vrhp', ['renderedHorizontal', 'diagonal', 'highestHorizontal', 'meanHorizontal']]])

/** The Compare table's words for a column, with a tool's own words for a column whose figure means something of its own. */
function compareWordsOf(tool: Tool, words: Messages['compare']): (id: CompareColumnId) => ColumnWords {
    const ownIds: readonly CompareColumnId[] = ownWordIds.get(tool) ?? []
    const ownWords: ReadonlyMap<string, ColumnWords> = new Map(Object.entries(words.vrhpColumns))

    return (id) => (ownIds.includes(id) ? ownWords.get(id) : undefined)
        ?? { label: wordsFor(words.columnLabels, id), title: wordsFor(words.columnTitles, id) }
}

const columnsById = new Map(allColumns.map((column) => [column.id, column]))
const figureColumnOf = (id: CompareColumnId): FigureColumn[] => {
    const column = columnsById.get(id)

    return column === undefined ? [] : [column]
}
const columnsOf = <Id extends CompareColumnId>(ids: readonly Id[], wordsOf: (id: Id) => ColumnWords): Column[] =>
    ids.flatMap((id) => figureColumnOf(id).map((column) => ({ ...column, ...wordsOf(id) })))

/** Every column the tool's figures can fill, in table order. */
export const columnsFor = (tool: Tool, words: Messages['compare']): Column[] =>
    columnsOf(withArea(tool, toolColumns.get(tool) ?? [], ['area', 'overlapArea']), compareWordsOf(tool, words))

const headlineIds: ReadonlyMap<Tool, readonly CompareColumnId[]> = new Map([
    ['atlas', ['highestHorizontal', 'meanHorizontal', 'renderedHorizontal', 'renderedGap']],
    ['vrhp', ['highestWidth', 'widthGap', 'highestHeight', 'heightGap']],
    ['wimfov', ['highestHorizontal', 'meanHorizontal', 'highestVertical']],
    ['testhmd', ['highestHorizontal', 'meanHorizontal', 'highestVertical', 'averagedHorizontal']],
])

/** The few figures a headset page leads with for the tool. */
export const headlineColumnsFor = (tool: Tool, words: Messages['compare']): Column[] =>
    columnsOf(withArea(tool, headlineIds.get(tool) ?? []), compareWordsOf(tool, words))

/** The width, height and diagonal columns, which name one shape's size in `radar.shapeFigures`. */
export type SizeColumnId = Extract<CompareColumnId, 'highestHorizontal' | 'highestWidth' | 'highestVertical' | 'highestHeight' | 'diagonal'>
const sizeIds: readonly SizeColumnId[] = ['highestHorizontal', 'highestVertical', 'highestWidth', 'highestHeight', 'diagonal']

/** A column of one shape's size, named in short words. */
export interface SizeColumn extends FigureColumn {
    readonly id: SizeColumnId
    readonly label: string
}

/** Width, height and diagonal, of those the tool's figures can fill; filled from a single shape's row (`singleShapeRow`), they give that shape's own. */
export function sizeColumnsFor(tool: Tool, labels: Messages['radar']['shapeFigures']['labels']): SizeColumn[] {
    const toolIds: readonly CompareColumnId[] = toolColumns.get(tool) ?? []

    const labelOf = (id: SizeColumnId): string => (id === 'diagonal' && angleOriginOf(tool) === 'picture' ? labels.outerCorner : wordsFor(labels, id))

    return sizeIds
        .filter((id) => toolIds.includes(id))
        .flatMap((id) => figureColumnOf(id).map((column) => ({ ...column, id, label: labelOf(id) })))
}

/** The figures a headset page lists for single measures, which take their short words from `measureList`. */
export type MeasureListColumnId = Extract<
    CompareColumnId,
  'area' | 'highestHorizontal' | 'highestVertical' | 'highestOverlap' | 'renderedGap' | 'highestWidth' | 'highestHeight' | 'widthGap'
>
const measureListIds: ReadonlyMap<Tool, readonly MeasureListColumnId[]> = new Map([
    ['atlas', ['highestHorizontal', 'highestVertical', 'highestOverlap', 'renderedGap']],
    ['vrhp', ['highestWidth', 'highestHeight', 'widthGap']],
    ['wimfov', ['highestHorizontal', 'highestVertical', 'highestOverlap']],
    ['testhmd', ['highestHorizontal', 'highestVertical']],
])
const measureListIdsOf = (tool: Tool): MeasureListColumnId[] => withArea(tool, measureListIds.get(tool) ?? [])

/** The figures a headset page lists for each single measure of the tool, in short words. */
export const measureListColumnsFor = (tool: Tool, { figureLabels, figureTitles }: Messages['measureList']): Column[] =>
    columnsOf(measureListIdsOf(tool), (id) => ({ label: wordsFor(figureLabels, id), title: wordsFor(figureTitles, id) }))

/** A sortable column of a list of single measures, headed in words. */
export interface MeasureListSortColumn<Row> extends SortableColumn<Row> {
    readonly label: string
    readonly title?: string | undefined
}

/** The tool's measure list columns, each sorting a list's rows by that column's cell in `row.figures`. */
export const measureListSortColumnsFor = <Row extends { readonly figures: readonly MeasureListCell[] }>(
    tool: Tool,
    words: Messages['measureList'],
): MeasureListSortColumn<Row>[] =>
    measureListColumnsFor(tool, words).map(({ id, label, title }, columnIndex) => ({
        id,
        label,
        title,
        words: false,
        value: (row) => row.figures.at(columnIndex)?.value,
    }))

export function formatCell(column: FigureColumn, row: CompareRow): string {
    if (column.display !== undefined) return column.display(row)
    const value = column.value(row)

    if (value === undefined) return '—'
    return column.unit === '' ? String(value) : formatDegrees(value, column.unit === '%' ? ' %' : '°')
}

/** A cell's text in parts: the left and right eye's figures apart for a column showing both, else the one text. */
export function cellParts(column: FigureColumn, row: CompareRow): string[] {
    if (column.pair === undefined) return [formatCell(column, row)]
    const [left, right] = column.pair

    return [formatDegrees(left(row)), formatDegrees(right(row))]
}

/** One shape's figures as a row, a measure's or a mean's, which every column then reads as that shape's own. */
export const singleShapeRow = (headset: string, shape: Pick<Submission, 'tool' | 'measures' | 'ceiling'>): CompareRow => ({
    key: headset,
    headset,
    name: '',
    figures: figuresOfMeasure(shape),
    total: 1,
})

/** A single measure's cell in a measure list column: its text in parts, and what it sorts by. */
export interface MeasureListCell {
    readonly parts: readonly string[]
    readonly value: number | undefined
}

/**
 * A single measure's cells in its tool's measure list columns; every part of a cell but the last
 * ends with the separator, so a narrow cell wraps only between them.
 */
export function measureListCells(submission: Submission): MeasureListCell[] {
    const row = singleShapeRow(submission.headset, submission)

    return measureListIdsOf(submission.tool).flatMap(figureColumnOf).map((column) => {
        const parts = cellParts(column, row)

        return { parts: parts.map((text, partIndex) => (partIndex < parts.length - 1 ? `${text} /` : text)), value: column.value(row) }
    })
}

/** Rows ordered by a column; rows without that figure go last either way, and equal rows by name. */
export const sortRows = <Row extends CompareRow>(rows: readonly Row[], column: FigureColumn, descending: boolean): Row[] =>
    sortByValue(
        [...rows].sort((first, second) => first.name.localeCompare(second.name)),
        column.value,
        descending,
    )

/** The column a table sorts by: the chosen one while it is shown, else the first shown column. */
export const sortColumnOf = <Shown extends FigureColumn>(shown: readonly Shown[], chosen: CompareColumnId | null): Shown | undefined =>
    shown.find((column) => column.id === chosen) ?? shown[0]

/**
 * The columns shown once `id` is toggled, in the tool's order (`all`). The last shown column stays,
 * so the table never loses every figure; `shown` itself comes back then, so a caller can tell
 * nothing changed.
 */
export function toggledColumns<Shown extends readonly CompareColumnId[]>(
    all: readonly CompareColumnId[],
    shown: Shown,
    id: CompareColumnId,
): Shown | CompareColumnId[] {
    if (!shown.includes(id)) return all.filter((column) => column === id || shown.includes(column))
    return shown.length > 1 ? shown.filter((column) => column !== id) : shown
}

/** A model whose units report drawing noticeably different pictures, by `degrees` (see `unitDifference`). */
export interface UnitWarning {
    readonly headset: string
    readonly name: string
    readonly degrees: number
}

/**
 * Shown with the model-average columns: each model whose units report drawing noticeably different
 * pictures, once, in row order; none while no such column is shown.
 */
export function unitWarningsOf(rows: readonly CompareRow[], shown: readonly FigureColumn[]): UnitWarning[] {
    if (!shown.some((column) => column.id.startsWith('averaged'))) return []
    const byHeadset = new Map<string, UnitWarning>()

    for (const { headset, name, averaged } of rows) {
        const degrees = averaged === null || averaged === undefined ? null : unitDifference(averaged)

        if (degrees !== null && !byHeadset.has(headset)) byHeadset.set(headset, { headset, name, degrees })
    }
    return [...byHeadset.values()]
}
