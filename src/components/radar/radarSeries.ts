/** One shape on the radar: a headset's figures, or one measure. */

import type { Messages } from '../../i18n/messages.ts'
import { renderedFrameOf, type RenderedFrame } from '../../lib/ceiling.ts'
import { meanShapeOf, type Combined } from '../../lib/fovStats.ts'
import { averagedHeadFrame, averagedPictureFrame, entersAverage, renderedDifferences, unitDifference, type RenderedAverage } from '../../lib/renderedAverage.ts'
import { loadedValue, type Loaded } from '../../lib/publishedFiles.ts'
import { angleOriginOf, showsRenderedAverage, type EyeMeasures, type Gaze, type Submission, type Tool } from '../../lib/submission.ts'

/** A published measure drawn on its own for a group, which the legend names and links to. */
export interface DrawnMeasure {
    readonly issue: number
    readonly author: string
}

/** Whose rendered field of view an outline shows, each drawn and ticked on its own. */
export type OutlineKind = 'average' | 'own'

/** The words of the legend's entries and of the notes about each outline. */
export type SeriesWords = Messages['radar']['series']

export interface RadarSeries {
    readonly key: string
    /** The legend's text. */
    readonly label: string
    /** The name in the "Looking through" choice. */
    readonly name: string
    /** A colour slot from 1. */
    readonly colour: number
    /** Drawn dashed: a measure of the visitor's own, which nobody else sees. */
    readonly dashed?: boolean | undefined
    /** Null when no measure matches the filters, or for a group drawn only through its mean. */
    readonly measures: EyeMeasures | null
    /** A group's mean shape, which the radar can draw too; null for a single measure. */
    readonly meanMeasures: EyeMeasures | null
    /** The legend's text for the mean shape. */
    readonly meanLabel: string
    /** The published measure the series draws, for the legend to name and link; null when its label names it, or for a group. */
    readonly drawn: DrawnMeasure | null
    /** The rendered field of view of the series' own headsets, drawn as an outline per eye. */
    readonly rendered: RenderedFrame | undefined
    /** Whose rendered field of view the outline is: the model's average for a group, the unit's own for a measure. */
    readonly outlineKind: OutlineKind
    /**
     * Whether the model's average stands for the series' headset: a group's always does; a measure's
     * when its headset is at stock and its rendered field of view isn't off from the average.
     */
    readonly standsForModel: boolean
    /** Where the outline comes from, for the note under the chart. */
    readonly renderedNote: string
    /** How far apart units of the series' model are, when they report drawing noticeably different pictures (see `unitDifference`). */
    readonly unitDifference: number | null
    /** Completes "Clear: inside …" under "What you see". */
    readonly seeText: string
    /** Where the eyes looked while measuring: the measure's own, or for a group the one gaze the filters let through; mixed when they let both through. */
    readonly gaze: Gaze | 'mixed'
    /** Draws the rendered outline even while no shape of the series is shown: a headset whose measures are their own series. */
    readonly outlineAlone?: boolean
}

interface AggregateSeriesOptions {
    readonly words: SeriesWords
    readonly key: string
    /** The legend's name for the group: the headset's name, or "Everyone". */
    readonly name: string
    readonly colour: number
    /** The group's figures after the filters, or null when they couldn't be loaded. */
    readonly combined: Combined | null
    readonly seeText: string
    readonly tool: Tool
    /** The model's averaged rendered field of view, a loaded null when it has none; null while loading. */
    readonly average: Loaded<RenderedAverage | null> | null
    /** The gazes the filters let into the group; none lets every gaze in. */
    readonly filterGazes: readonly Gaze[]
}

/** The one gaze the filters let through, or mixed when they let more than one through. */
function gazeLetThrough(filterGazes: readonly Gaze[]): Gaze | 'mixed' {
    const [only, ...others] = filterGazes

    return only !== undefined && others.length === 0 ? only : 'mixed'
}

function missingAverageNote(words: SeriesWords, name: string, average: Loaded<RenderedAverage | null> | null): string {
    if (average === null) return words.loadingAverage({ name })

    if (!average.ok) return words.averageFailed({ name })
    return words.noAverage({ name })
}

/**
 * A group's outline: its model's averaged pictures, from the FOV Atlas measures that read their
 * edges, in the tool's own terms: from the direction each eye's picture faces or from straight ahead of the
 * head. None for a tool that never shows the average.
 */
function averagedOutline(
    words: SeriesWords,
    name: string,
    tool: Tool,
    loaded: Loaded<RenderedAverage | null> | null,
): Pick<RadarSeries, 'rendered' | 'renderedNote' | 'unitDifference'> {
    if (!showsRenderedAverage(tool)) return { rendered: undefined, renderedNote: '', unitDifference: null }
    const average = loadedValue(loaded)
    const rendered = angleOriginOf(tool) === 'picture' ? averagedPictureFrame(average) : averagedHeadFrame(average)

    return {
        rendered,
        renderedNote: rendered === undefined ? missingAverageNote(words, name, loaded) : words.modelAverage({ name, count: average?.count ?? 0 }),
        unitDifference: average === null ? null : unitDifference(average),
    }
}

/**
 * Everyone measured on a headset who passes the filters, drawn through their mean shape, with the
 * average of what the model's headsets report drawing.
 */
export function aggregateSeries({ words, key, name, colour, combined, seeText, tool, average, filterGazes }: AggregateSeriesOptions): RadarSeries {
    const matching = combined !== null && combined.count > 0 ? combined : null
    const meanLabel = matching === null ? '' : words.mean({ name, count: matching.count })

    return {
        key,
        label: matching !== null ? meanLabel : combined === null ? words.couldntLoad({ name }) : words.noMatch({ name }),
        measures: null,
        drawn: null,
        name,
        colour,
        meanMeasures: matching === null ? null : meanShapeOf(matching.stats),
        meanLabel,
        ...averagedOutline(words, name, tool, average),
        outlineKind: 'average',
        standsForModel: true,
        seeText,
        gaze: gazeLetThrough(filterGazes),
    }
}

interface MeasureSeriesOptions extends Pick<RadarSeries, 'key' | 'label' | 'name' | 'colour' | 'dashed' | 'seeText'> {
    readonly words: SeriesWords
    readonly submission: Pick<Submission, 'measures' | 'ceiling' | 'gaze' | 'tuning'>
    readonly drawn?: DrawnMeasure | undefined
    /** The model's averaged rendered field of view, which tells whether the measure's headset is off from it. */
    readonly average?: Loaded<RenderedAverage | null> | null | undefined
}

/** A headset at stock whose rendered field of view isn't off from its model's average, for which that average stands. */
const standsForModelOf = (submission: Pick<Submission, 'ceiling' | 'tuning'>, average: Loaded<RenderedAverage | null> | null | undefined): boolean =>
    entersAverage(submission) && renderedDifferences(submission, loadedValue(average)).length === 0

/** A single measure, with the outline of what its own headset reported drawing when it has one. */
export function measureSeries({ words, key, label, name, colour, dashed, seeText, submission, drawn, average }: MeasureSeriesOptions): RadarSeries {
    return {
        key,
        label,
        name,
        colour,
        dashed,
        measures: submission.measures,
        meanMeasures: null,
        meanLabel: '',
        drawn: drawn ?? null,
        rendered: renderedFrameOf(submission),
        outlineKind: 'own',
        standsForModel: standsForModelOf(submission, average),
        renderedNote: words.measureOutline({ name, source: submission.ceiling.source }),
        unitDifference: null,
        seeText,
        gaze: submission.gaze,
    }
}

/**
 * A group followed by its ticked measures. The model's average is outlined beside them only while
 * it stands for one of them: a headset at stock whose rendered field of view isn't off.
 */
export function withAverageBeside(group: RadarSeries, measures: readonly RadarSeries[]): RadarSeries[] {
    const averageStands = measures.length === 0 || measures.some((measure) => measure.standsForModel)
    const shownGroup: RadarSeries = averageStands ? group : { ...group, rendered: undefined, renderedNote: '', unitDifference: null, outlineAlone: false }

    return [shownGroup, ...measures]
}
