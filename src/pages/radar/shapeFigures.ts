/**
 * The lines above the radar on Compare and the headset pages: each shape the radar draws, with its own width, height and
 * diagonal, as far as the tool measures them.
 */

import { formatCell, singleShapeRow, sizeColumnsFor, type SizeColumnId } from '../columns.ts'
import { drawnShapesOf, type DrawnShapeSettings } from '../../components/radar/radarDrawing.ts'
import type { RadarSeries } from '../../components/radar/radarSeries.ts'
import { colourClass } from '../../components/seriesColour.ts'
import type { Messages } from '../../i18n/messages.ts'
import type { EyeMeasures, Tool } from '../../lib/submission.ts'

export interface ShapeFigure {
    readonly id: SizeColumnId
    readonly label: string
    /** Formatted as the table formats it, a dash when the shape lacks it. */
    readonly value: string
}

export interface ShapeFigureLine {
    /** The key of the curve the line stands for. */
    readonly key: string
    readonly colourClass: string
    readonly name: string
    readonly figures: readonly ShapeFigure[]
}

export interface ShapeFigureOptions {
    readonly tool: Tool
    readonly series: readonly RadarSeries[]
    /** The radar's options, which decide the shapes it draws. */
    readonly radar: DrawnShapeSettings
    readonly labels: Messages['radar']['shapeFigures']['labels']
}

/**
 * One line per shape the radar draws, in the legend's order and colours: a measure under its
 * series' name, a group's mean under its mean's legend text. Each figure is worked out from the
 * angles drawn, so a mean's width is that of the mean shape. A headset with no shape drawn has no
 * line, as it has none on the radar.
 */
export function shapeFigureLines({ tool, series, radar, labels }: ShapeFigureOptions): ShapeFigureLine[] {
    const columns = sizeColumnsFor(tool, labels)
    const lineOf = (key: string, colour: number, name: string, measures: EyeMeasures): ShapeFigureLine => {
        const row = singleShapeRow(key, { tool, measures, ceiling: { source: 'none' } })

        return {
            key,
            colourClass: colourClass(colour),
            name,
            figures: columns.map((column) => ({ id: column.id, label: column.label, value: formatCell(column, row) })),
        }
    }

    return drawnShapesOf(series, radar).flatMap((item) => [
        ...(item.measures === null ? [] : [lineOf(item.key, item.colour, item.name, item.measures)]),
        ...(item.meanMeasures === null ? [] : [lineOf(`${item.key}:mean`, item.colour, item.meanLabel, item.meanMeasures)]),
    ])
}
