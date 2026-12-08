/** One shape on the radar: a headset's figures, or one measure. */

import type { Messages } from '../../i18n/messages.ts'
import { renderedFrameOf, type RenderedFrame } from '../../lib/ceiling.ts'
import { meanShapeOf, type Combined } from '../../lib/fovStats.ts'
import { averagedHeadFrame, averagedPictureFrame, unitDifference, type RenderedAverage } from '../../lib/renderedAverage.ts'
import { loadedValue, type Loaded } from '../../lib/publishedFiles.ts'
import { angleOriginOf, hasViewArea, showsRenderedAverage, type EyeMeasures, type Submission, type Tool } from '../../lib/submission.ts'

/** A published measure drawn on its own for a group, which the legend names and links to. */
export interface DrawnMeasure {
  readonly issue: number
  readonly author: string
}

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
  /** Where the outline comes from, for the note under the chart. */
  readonly renderedNote: string
  /** How far apart units of the series' model are, when they report drawing noticeably different pictures (see `unitDifference`). */
  readonly unitDifference: number | null
  /** Completes "Clear: inside …" under "What you see". */
  readonly seeText: string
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
}

function missingAverageNote(words: SeriesWords, name: string, average: Loaded<RenderedAverage | null> | null): string {
  if (average === null) return words.loadingAverage({ name })
  if (!average.ok) return words.averageFailed({ name })
  return words.noAverage({ name })
}

/**
 * A group's outline: its model's averaged pictures, from the FOV Atlas measures that read their
 * edges, in the tool's own terms: from the centre of each picture or from straight ahead of the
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
 * How a tool's highest measure is chosen: the largest for a tool whose measures carry an area (see
 * `viewArea.ts`), the widest for the others.
 */
export type HighestKind = 'largest' | 'widest'
export const highestKindOf = (tool: Tool): HighestKind => (hasViewArea(tool) ? 'largest' : 'widest')

/** What a tool's highest measure is the largest or the widest of: the area both eyes see, one eye's picture width, or both eyes' horizontal. */
export type HighestBasis = 'area' | 'pictureWidth' | 'horizontal'
export function highestBasisOf(tool: Tool): HighestBasis {
  if (hasViewArea(tool)) return 'area'
  return angleOriginOf(tool) === 'picture' ? 'pictureWidth' : 'horizontal'
}

/**
 * Everyone measured on a headset who passes the filters, drawn through their mean shape, with the
 * average of what the model's headsets report drawing.
 */
export function aggregateSeries({ words, key, name, colour, combined, seeText, tool, average }: AggregateSeriesOptions): RadarSeries {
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
    seeText,
  }
}

interface MeasureSeriesOptions extends Pick<RadarSeries, 'key' | 'label' | 'name' | 'colour' | 'dashed' | 'seeText'> {
  readonly words: SeriesWords
  readonly submission: Pick<Submission, 'measures' | 'ceiling'>
  /** False draws no outline: one drawn beside its headset's group, which outlines the model's average. */
  readonly ownOutline: boolean
  readonly drawn?: DrawnMeasure | undefined
}

/** A single measure, with the outline of what its own headset reported drawing when it has one and `ownOutline` asks for it. */
export function measureSeries({ words, key, label, name, colour, dashed, seeText, submission, ownOutline, drawn }: MeasureSeriesOptions): RadarSeries {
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
    rendered: ownOutline ? renderedFrameOf(submission) : undefined,
    renderedNote: ownOutline ? words.measureOutline({ name, source: submission.ceiling.source }) : '',
    unitDifference: null,
    seeText,
  }
}
