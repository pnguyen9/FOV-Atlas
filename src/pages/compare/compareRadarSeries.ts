/** What Compare draws on its radar, worded for the series list and the chart's descriptions. */

import type { ChosenMeasure } from './useTickedMeasureLists.ts'
import { headsetName } from '../../lib/headsets.ts'
import { aggregateSeries, measureSeries, withOneOutline, type RadarSeries, type SeriesWords } from '../../components/radar/radarSeries.ts'
import type { Messages } from '../../i18n/messages.ts'
import type { Combined } from '../../lib/fovStats.ts'
import { highestKindOf } from '../../lib/measureRanking.ts'
import type { Loaded } from '../../lib/publishedFiles.ts'
import type { RenderedAverage } from '../../lib/renderedAverage.ts'
import type { Gaze, Tool } from '../../lib/submission.ts'
import type { SeriesPick } from '../../state/compareState.ts'
import { measureNamingOf } from '../../state/localMeasures.ts'

export interface CompareRadarSeriesOptions {
    readonly tool: Tool
    /** The ticked headsets, in the order they were ticked. */
    readonly picks: readonly SeriesPick[]
    readonly chosen: readonly ChosenMeasure[]
    /** Each headset's filtered aggregate; null or missing when it could not be loaded. */
    readonly combined: ReadonlyMap<string, Combined | null>
    readonly averages: ReadonlyMap<string, Loaded<RenderedAverage | null>>
    readonly highestOf: (headset: string) => number | undefined
    /** The gazes the filters let in; none lets every gaze in. */
    readonly filterGazes: readonly Gaze[]
    readonly words: { readonly compare: Messages['compare']['series']; readonly radar: SeriesWords }
}

/**
 * Each ticked headset's mean in the headset's colour, then each measure ticked for it, in its own
 * colour, outlined with what its own headset reported drawing; the model's averaged outline is
 * drawn only while no ticked measure of the headset has an outline of its own.
 */
export function compareRadarSeries({ tool, picks, chosen, combined, averages, highestOf, filterGazes, words }: CompareRadarSeriesOptions): RadarSeries[] {
    const kind = highestKindOf(tool)

    return picks.flatMap((pick) => {
        const name = headsetName({ headset: pick.key })
        const own = chosen.filter((measure) => measure.headset === pick.key)
        const group: RadarSeries = {
            ...aggregateSeries({
                words: words.radar,
                key: pick.key,
                name,
                colour: pick.slot,
                combined: combined.get(pick.key) ?? null,
                seeText: words.compare.meanSee({ name }),
                tool,
                average: averages.get(pick.key) ?? null,
                filterGazes,
            }),
            outlineAlone: own.length > 0,
        }
        const highest = highestOf(pick.key)
        const measures = own.map(({ slot, listed }): RadarSeries => {
            const naming = measureNamingOf(listed)
            const isHighest = listed.issue === highest
            const yours = words.compare.yours({ name })
            const measureSee = naming.local
                ? words.compare.yoursSee({ name })
                : words.compare.measureSee({ sender: naming.sender, issue: naming.issue, name })

            return measureSeries({
                words: words.radar,
                key: String(listed.issue),
                label: naming.local ? yours : isHighest ? words.compare.highestLabel({ name, kind }) : name,
                name: naming.local ? yours : own.length > 1 ? words.compare.numbered({ name, issue: listed.issue }) : name,
                colour: slot,
                dashed: naming.local,
                seeText: isHighest ? words.compare.highestSee({ kind, name }) : measureSee,
                submission: listed.entry.submission,
                drawn: naming.local ? undefined : { issue: naming.issue, author: naming.sender },
            })
        })

        return withOneOutline(group, measures)
    })
}
