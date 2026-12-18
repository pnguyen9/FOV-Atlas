/**
 * The shape figure lines above the radar, kept in step with the series drawn and the radar's mean
 * setting, for Compare and the headset pages alike.
 */

import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import { shapeFigureLines, type ShapeFigureLine } from './shapeFigures.ts'
import type { RadarSeries } from '../../components/radar/radarSeries.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import type { Tool } from '../../lib/submission.ts'
import { useCompareState } from '../../state/compareState.ts'

export interface ShapeFiguresOptions {
    /** Null while no tool is chosen. */
    readonly tool: MaybeRefOrGetter<Tool | null>
    readonly series: MaybeRefOrGetter<readonly RadarSeries[]>
}

/** Each shape the radar draws, with its own size; none while nothing is drawn. */
export function useShapeFigures({ tool, series }: ShapeFiguresOptions): ComputedRef<ShapeFigureLine[]> {
    const compareState = useCompareState()
    const labels = useMessages().radar.shapeFigures.labels

    return computed(() => shapeFigureLines({ tool: toValue(tool), series: toValue(series), showMean: compareState.radar.showMean, labels }))
}
