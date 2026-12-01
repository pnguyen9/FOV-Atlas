/** One shape on the radar: a headset's figures, or one measure. */

import { renderedFrameOf, type OutlinePoint, type RenderedFrame } from '../../lib/ceiling.ts'
import { meanShapeOf, type Combined, type OneEyeValue } from '../../lib/fovStats.ts'
import { averagedHeadFrame, averagedPictureFrame, unitDifference, unitDifferenceWords, type RenderedAverage } from '../../lib/renderedAverage.ts'
import { loadedValue, type Loaded } from '../../lib/siteData.ts'
import { angleOriginOf, showsRenderedAverage, type EyeMeasure, type EyeMeasures, type Submission, type Tool } from '../../lib/submission.ts'
import { hasViewArea } from '../../lib/viewArea.ts'

/** A published measure drawn on its own for a group, which the legend names and links to. */
export interface DrawnMeasure {
  readonly issue: number
  readonly author: string
}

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
  /** Said next to the note when units of the series' model report drawing noticeably different pictures. */
  readonly renderedWarning: string | null
  /** Completes "Clear: inside …" under "What you see". */
  readonly seeText: string
  /** Draws the rendered outline even while no shape of the series is shown: a headset whose measures are their own series. */
  readonly outlineAlone?: boolean
}

export const colourClass = (colour: number): string => `series-${String(colour)}`

interface AggregateSeriesOptions {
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

const warningOf = (average: RenderedAverage | null): string | null => {
  const difference = average === null ? null : unitDifference(average)
  return difference === null ? null : unitDifferenceWords(difference)
}

function missingAverageNote(name: string, average: Loaded<RenderedAverage | null> | null): string {
  if (average === null) return `${name}: loading the model's averaged rendered field of view…`
  if (!average.ok) return `${name}: the model's averaged rendered field of view couldn't be loaded. Try again in a moment`
  return `${name}: no FOV Atlas measure of this model has read what it draws yet`
}

/**
 * A group's outline: its model's averaged pictures, from the FOV Atlas measures that read their
 * edges, in the tool's own terms: from the centre of each picture or from straight ahead of the
 * head. None for a tool that never shows the average.
 */
function averagedOutline(
  name: string,
  tool: Tool,
  loaded: Loaded<RenderedAverage | null> | null,
): Pick<RadarSeries, 'rendered' | 'renderedNote' | 'renderedWarning'> {
  if (!showsRenderedAverage(tool)) return { rendered: undefined, renderedNote: '', renderedWarning: null }
  const average = loadedValue(loaded)
  const rendered = angleOriginOf(tool) === 'picture' ? averagedPictureFrame(average) : averagedHeadFrame(average)
  const headsets = average?.count ?? 0
  return {
    rendered,
    renderedNote:
      rendered === undefined
        ? missingAverageNote(name, loaded)
        : `${name}: average of ${String(headsets)} ${headsets === 1 ? 'headset' : 'headsets'} of this model, as they report drawing it`,
    renderedWarning: warningOf(average),
  }
}

/**
 * How a tool's highest measure is chosen, in words: the largest for a tool whose measures carry an
 * area (see `viewArea.ts`), the widest for the others.
 */
const highestAdjective = (tool: Tool): string => (hasViewArea(tool) ? 'largest' : 'widest')
export const highestMeasureWords = (tool: Tool): string => `${highestAdjective(tool)} measure`

/** What a tool's highest measure is the largest or the widest of. */
export function highestBasis(tool: Tool): string {
  if (hasViewArea(tool)) return 'the area both eyes see'
  return angleOriginOf(tool) === 'picture' ? 'the width of one eye' : 'the horizontal of both eyes'
}

const meanLabelOf = (name: string, matching: Combined): string => `${name} · mean (n=${String(matching.count)})`

/**
 * Everyone measured on a headset who passes the filters, drawn through their mean shape, with the
 * average of what the model's headsets report drawing.
 */
export function aggregateSeries({ key, name, colour, combined, seeText, tool, average }: AggregateSeriesOptions): RadarSeries {
  const matching = combined !== null && combined.count > 0 ? combined : null
  return {
    key,
    label: matching !== null ? meanLabelOf(name, matching) : combined === null ? `${name} · couldn't load` : `${name} · no matching measure`,
    measures: null,
    drawn: null,
    name,
    colour,
    meanMeasures: matching === null ? null : meanShapeOf(matching.stats),
    meanLabel: matching === null ? '' : meanLabelOf(name, matching),
    ...averagedOutline(name, tool, average),
    seeText,
  }
}

/** Words for where a single measure's outline comes from. */
function measureRenderedNote(who: string, submission: Pick<Submission, 'ceiling'>): string {
  if (submission.ceiling.source === 'measured') return `${who}: what the headset reported drawing while measuring`
  if (submission.ceiling.source === 'link') return `${who}: its link gives only rendered totals, not an outline`
  return `${who}: the headset's report wasn't read`
}

interface MeasureSeriesOptions extends Pick<RadarSeries, 'key' | 'label' | 'name' | 'colour' | 'dashed' | 'seeText'> {
  readonly submission: Pick<Submission, 'measures' | 'ceiling'>
  /** False draws no outline: one drawn beside its headset's group, which outlines the model's average. */
  readonly ownOutline: boolean
  readonly drawn?: DrawnMeasure | undefined
}

/** A single measure, with the outline of what its own headset reported drawing when it has one and `ownOutline` asks for it. */
export function measureSeries({ key, label, name, colour, dashed, seeText, submission, ownOutline, drawn }: MeasureSeriesOptions): RadarSeries {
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
    renderedNote: ownOutline ? measureRenderedNote(name, submission) : '',
    renderedWarning: null,
    seeText,
  }
}

/** A series as the chart draws it, for one eye mode. */
export interface ChartCurve {
  readonly key: string
  readonly colourClass: string
  readonly label: string
  /** The published measure the shape is, for the legend to name and link. */
  readonly drawn: DrawnMeasure | null
  readonly shape: EyeMeasure
  /** Angles only one eye has, drawn as marked dots beside an either-eye or both-eyes shape. */
  readonly oneEye: readonly OneEyeValue[]
  readonly filled: boolean
  readonly dashed: boolean
  readonly emphasised: boolean
  /** A group's mean: thinner and dash-dotted. */
  readonly mean: boolean
}

/** The outlines of a series' rendered pictures, one per eye shown. */
export interface ChartOutline {
  readonly key: string
  readonly colourClass: string
  readonly outlines: readonly (readonly OutlinePoint[])[]
}
