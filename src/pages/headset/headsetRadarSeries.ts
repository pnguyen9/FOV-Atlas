/** What the headset page draws on its radar, worded for the series list and the chart's descriptions. */

import { aggregateSeries, measureSeries, withAverageBeside, type RadarSeries, type SeriesWords } from '../../components/radar/radarSeries.ts'
import type { Messages } from '../../i18n/messages.ts'
import type { Combined } from '../../lib/fovStats.ts'
import type { Loaded } from '../../lib/publishedFiles.ts'
import type { RenderedAverage } from '../../lib/renderedAverage.ts'
import type { ListedEntry } from '../../lib/storeSchema.ts'
import type { Gaze, Tool } from '../../lib/submission.ts'
import type { SeriesPick } from '../../state/compareState.ts'
import { measureNamingOf } from '../../state/localMeasures.ts'

/** Everyone's mean takes the first colour; ticked measures take the next ones. */
export const everyoneColour = 1

export interface HeadsetRadarSeriesOptions {
    readonly tool: Tool
    /** The model's aggregate through the soft filters; null while it loads or when it couldn't be loaded. */
    readonly combined: Combined | null
    /** The model's averaged rendered field of view; null while loading or when not shown. */
    readonly average: Loaded<RenderedAverage | null> | null
    /** The ticked measures, keyed by issue, in the order they were ticked. */
    readonly picks: readonly SeriesPick[]
    /** The listed measure of an issue; undefined until its page of the list is loaded. */
    readonly listedOf: (issue: number) => ListedEntry | undefined
    /** The gazes the filters let in; none lets every gaze in. */
    readonly filterGazes: readonly Gaze[]
    readonly words: { readonly headset: Messages['headsetPage']['series']; readonly radar: SeriesWords }
}

/**
 * Everyone's mean, drawn when the radar options ask for it, outlined with the model's average, then
 * each ticked measure whose row is loaded, outlined with what its own headset reported drawing.
 */
export function headsetRadarSeries({ tool, combined, average, picks, listedOf, filterGazes, words }: HeadsetRadarSeriesOptions): RadarSeries[] {
    const everyone = aggregateSeries({
        words: words.radar,
        key: 'everyone',
        name: words.headset.everyone,
        colour: everyoneColour,
        combined,
        seeText: words.headset.everyoneSee,
        tool,
        average,
        filterGazes,
    })
    const measures = picks.flatMap((pick) => {
        const listed = listedOf(Number(pick.key))

        if (listed === undefined) return []
        const naming = measureNamingOf(listed)

        return [
            measureSeries({
                words: words.radar,
                key: pick.key,
                label: naming.local ? words.headset.yoursLabel : words.headset.label(naming),
                name: naming.local ? words.headset.yoursName : words.headset.name(naming),
                colour: pick.slot,
                dashed: naming.local,
                seeText: naming.local ? words.headset.yoursSee : words.headset.see(naming),
                submission: listed.entry.submission,
                average,
            }),
        ]
    })

    return withAverageBeside(everyone, measures)
}
