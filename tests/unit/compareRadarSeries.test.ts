import { describe, expect, it } from 'vitest'
import { messages } from './allMessages'
import { compareRadarSeries, type CompareRadarSeriesOptions } from '../../src/pages/compare/compareRadarSeries'
import type { ChosenMeasure } from '../../src/pages/compare/useTickedMeasureLists'
import { combineCells, type Combined, type Filters } from '../../src/lib/fovStats'
import { renderedAverageOf } from '../../src/lib/renderedAverage'
import { aggregatePages } from '../../src/lib/storeAggregation'
import { emptyPage } from '../../src/lib/storeSchema'
import { withEntry } from '../../src/lib/storeUpdates'
import type { Submission } from '../../src/lib/submission'
import { atlasBeyond, atlasBeyondSecond, vrhpBeyond, vrhpBeyondThird, vrhpIndex } from './siteFixtures'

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
const chosenOf = (issue: number, submission: Submission, slot: number, author = 'amber-kite'): ChosenMeasure => ({
    headset: submission.headset,
    slot,
    listed: { issue, entry: { author, submission } },
})

const options = (overrides: Partial<CompareRadarSeriesOptions>): CompareRadarSeriesOptions => ({
    tool: 'vrhp',
    picks: [],
    filterGazes: [],
    chosen: [],
    combined: new Map(),
    averages: new Map(),
    highestOf: () => undefined,
    words: { compare: messages.compare.series, radar: messages.radar.series },
    ...overrides,
})

describe('compareRadarSeries', () => {
    it('draws nothing while no headset is ticked', () => {
        expect(compareRadarSeries(options({ chosen: [chosenOf(4, vrhpIndex, 1)] }))).toEqual([])
    })

    it('gives each ticked headset its mean in its colour, in the order the headsets were ticked', () => {
        const series = compareRadarSeries(
            options({
                picks: [
                    { key: 'valve-index', slot: 2 },
                    { key: 'bigscreen-beyond-2', slot: 1 },
                ],
                combined: new Map([
                    ['valve-index', combinedOf([vrhpIndex])],
                    ['bigscreen-beyond-2', null],
                ]),
            }),
        )

        expect(series.map((drawn) => [drawn.label, drawn.colour, drawn.seeText, drawn.outlineAlone])).toEqual([
            ['Valve Index · mean (n=1)', 2, 'the mean on the Valve Index', false],
            ["Bigscreen Beyond 2 · couldn't load", 1, 'the mean on the Bigscreen Beyond 2', false],
        ])
    })

    it('names the highest measure by the tool’s kind, numbers several, and leaves the mean as an outline', () => {
        const series = compareRadarSeries(
            options({
                picks: [{ key: 'bigscreen-beyond-2', slot: 1 }],
                chosen: [chosenOf(1, vrhpBeyond, 1), chosenOf(3, vrhpBeyondThird, 2, 'jade-fox')],
                combined: new Map([['bigscreen-beyond-2', combinedOf([vrhpBeyond, vrhpBeyondThird])]]),
                highestOf: (headset) => (headset === 'bigscreen-beyond-2' ? 3 : undefined),
            }),
        )

        expect(series.map((drawn) => [drawn.key, drawn.label, drawn.name, drawn.colour, drawn.seeText])).toEqual([
            ['bigscreen-beyond-2', 'Bigscreen Beyond 2 · mean (n=2)', 'Bigscreen Beyond 2', 1, 'the mean on the Bigscreen Beyond 2'],
            ['1', 'Bigscreen Beyond 2', 'Bigscreen Beyond 2 #1', 1, 'the measure amber-kite sent in issue #1 on the Bigscreen Beyond 2'],
            ['3', 'Bigscreen Beyond 2 · widest measure', 'Bigscreen Beyond 2 #3', 2, 'the widest measure on the Bigscreen Beyond 2'],
        ])
        expect(series[0]?.outlineAlone).toBe(true)
        expect(series[2]?.drawn).toEqual({ issue: 3, author: 'jade-fox' })
    })

    it('dashes the visitor’s own measure and names it as theirs', () => {
        const series = compareRadarSeries(
            options({
                picks: [{ key: 'bigscreen-beyond-2', slot: 1 }],
                chosen: [chosenOf(-1, vrhpBeyond, 2, '')],
            }),
        )

        expect(series.slice(1).map((drawn) => [drawn.label, drawn.name, drawn.dashed, drawn.seeText, drawn.drawn])).toEqual([
            ['Bigscreen Beyond 2 · you', 'Bigscreen Beyond 2 · you', true, 'your measure on the Bigscreen Beyond 2', null],
        ])
    })

    it('outlines each headset with its model’s average, once loaded', () => {
        const average = renderedAverageOf('bigscreen-beyond-2', [atlasBeyond, atlasBeyondSecond])
        const seriesWith = (averages: CompareRadarSeriesOptions['averages']) =>
            compareRadarSeries(
                options({
                    tool: 'atlas',
                    picks: [{ key: 'bigscreen-beyond-2', slot: 1 }],
                    combined: new Map([['bigscreen-beyond-2', combinedOf([atlasBeyond])]]),
                    averages,
                }),
            )[0]?.renderedNote

        expect(seriesWith(new Map([['bigscreen-beyond-2', { ok: true, value: average }]]))).toBe('Bigscreen Beyond 2: model average over 2 FOV Atlas measures')
        expect(seriesWith(new Map())).toBe("Bigscreen Beyond 2: loading the model's average rendered field of view…")
    })
})
