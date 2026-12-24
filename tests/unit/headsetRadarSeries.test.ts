import { describe, expect, it } from 'vitest'
import { messages } from './allMessages'
import { headsetRadarSeries, type HeadsetRadarSeriesOptions } from '../../src/pages/headset/headsetRadarSeries'
import { combineCells, type Combined, type Filters } from '../../src/lib/fovStats'
import { renderedAverageOf } from '../../src/lib/renderedAverage'
import { aggregatePages } from '../../src/lib/storeAggregation'
import { emptyPage, type ListedEntry } from '../../src/lib/storeSchema'
import { withEntry } from '../../src/lib/storeUpdates'
import type { Submission } from '../../src/lib/submission'
import { atlasBeyond, atlasBeyondSecond, vrhpBeyond, vrhpBeyondThird } from './siteFixtures'

const anyFilters: Filters = { eyeDepth: [], noseBridge: [], tuning: [], gaze: [], background: [] }
const combinedOf = (submissions: readonly Submission[]): Combined => {
    const [first] = submissions

    if (first === undefined) throw new Error('no submission')
    const page = submissions.reduce(
        (built, submission, submissionIndex) => withEntry(built, submissionIndex + 1, { author: 'someone', submission }),
        emptyPage(first.tool, first.headset, 0),
    )

    return combineCells(aggregatePages(first.tool, first.headset, [page]), anyFilters)
}
const listedOf =
    (entries: readonly ListedEntry[]) =>
        (issue: number): ListedEntry | undefined =>
            entries.find((listed) => listed.issue === issue)

const options = (overrides: Partial<HeadsetRadarSeriesOptions>): HeadsetRadarSeriesOptions => ({
    tool: 'vrhp',
    combined: null,
    average: null,
    filterGazes: [],
    picks: [],
    listedOf: () => undefined,
    words: { headset: messages.headsetPage.series, radar: messages.radar.series },
    ...overrides,
})

describe('headsetRadarSeries', () => {
    it('draws everyone’s mean in the first colour, even before the figures load', () => {
        const series = headsetRadarSeries(options({}))

        expect(series.map((drawn) => [drawn.key, drawn.colour, drawn.seeText])).toEqual([['everyone', 1, 'the mean of every measure that matches the filters']])
    })

    it('adds each ticked measure in its colour, in the order ticked', () => {
        const series = headsetRadarSeries(
            options({
                combined: combinedOf([vrhpBeyond, vrhpBeyondThird]),
                picks: [
                    { key: '3', slot: 3 },
                    { key: '1', slot: 2 },
                ],
                listedOf: listedOf([
                    { issue: 1, entry: { author: 'amber-kite', submission: vrhpBeyond } },
                    { issue: 3, entry: { author: 'jade-fox', submission: vrhpBeyondThird } },
                ]),
            }),
        )

        expect(series.map((drawn) => [drawn.key, drawn.label, drawn.name, drawn.colour, drawn.dashed, drawn.seeText])).toEqual([
            ['everyone', 'Everyone · mean (n=2)', 'Everyone', 1, undefined, 'the mean of every measure that matches the filters'],
            ['3', 'jade-fox · issue #3', 'jade-fox #3', 3, false, 'the measure jade-fox sent in issue #3'],
            ['1', 'amber-kite · issue #1', 'amber-kite #1', 2, false, 'the measure amber-kite sent in issue #1'],
        ])
    })

    it('skips a ticked measure whose page of the list is not loaded', () => {
        const series = headsetRadarSeries(options({ picks: [{ key: '7', slot: 2 }] }))

        expect(series.map((drawn) => drawn.key)).toEqual(['everyone'])
    })

    it('dashes the visitor’s own measure and names it as theirs', () => {
        const series = headsetRadarSeries(
            options({
                picks: [{ key: '-1', slot: 2 }],
                listedOf: listedOf([{ issue: -1, entry: { author: '', submission: vrhpBeyond } }]),
            }),
        )

        expect(series.slice(1).map((drawn) => [drawn.label, drawn.name, drawn.dashed, drawn.seeText]))
            .toEqual([['you · compare only', 'you', true, 'your measure']])
    })

    it('outlines everyone’s mean with the model’s average, once loaded', () => {
        const average = renderedAverageOf('bigscreen-beyond-2', [atlasBeyond, atlasBeyondSecond])
        const noteWith = (loaded: HeadsetRadarSeriesOptions['average']) =>
            headsetRadarSeries(options({ tool: 'atlas', combined: combinedOf([atlasBeyond]), average: loaded }))[0]?.renderedNote

        expect(noteWith({ ok: true, value: average })).toContain('model average over 2 FOV Atlas measures')
        expect(noteWith(null)).toContain('loading')
    })
})
