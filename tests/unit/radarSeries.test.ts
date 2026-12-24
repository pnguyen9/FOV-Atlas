import { describe, expect, it } from 'vitest'
import { messages } from './allMessages'
import { aggregateSeries, measureSeries, withAverageBeside } from '../../src/components/radar/radarSeries'
import { combineCells, meanShapeOf, type Filters } from '../../src/lib/fovStats'
import { averagedHeadFrame, averagedPictureFrame, renderedAverageOf } from '../../src/lib/renderedAverage'
import { renderedFrameOf } from '../../src/lib/ceiling'
import type { Gaze, Tool } from '../../src/lib/submission'
import { aggregatePages } from '../../src/lib/storeAggregation'
import { emptyPage } from '../../src/lib/storeSchema'
import { withEntry } from '../../src/lib/storeUpdates'
import { atlasBeyond, atlasBeyondSecond, vrhpBeyond, wimfovBeyond } from './siteFixtures'

const words = messages.radar.series
const anyFilters: Filters = { eyeDepth: [], noseBridge: [], tuning: [], gaze: [], background: [] }
const average = renderedAverageOf('bigscreen-beyond-2', [atlasBeyond, atlasBeyondSecond])
const combinedOf = (tool: Tool, submission: typeof atlasBeyond) =>
    combineCells(
        aggregatePages(tool, submission.headset, [withEntry(emptyPage(tool, submission.headset, 0), 1, { author: 'someone', submission })]),
        anyFilters,
    )

const groupOf = (tool: Tool, submission: typeof atlasBeyond, loaded: Parameters<typeof aggregateSeries>[0]['average'], filterGazes: readonly Gaze[] = []) =>
    aggregateSeries({
        words,
        key: 'beyond',
        name: 'Beyond',
        colour: 1,
        combined: combinedOf(tool, submission),
        seeText: 'the mean',
        tool,
        average: loaded,
        filterGazes,
    })

describe('aggregateSeries', () => {
    it('outlines a group with its model’s averaged pictures, from the head', () => {
        const series = groupOf('atlas', atlasBeyond, { ok: true, value: average })

        expect(series.rendered).toEqual(averagedHeadFrame(average))
        expect(series.renderedNote).toBe('Beyond: model average over 2 FOV Atlas measures')
        expect(series.label).toBe('Beyond · mean (n=1)')
    })

    it('outlines a VR Headset Picker group from the centre of each picture', () => {
        expect(groupOf('vrhp', vrhpBeyond, { ok: true, value: average }).rendered).toEqual(averagedPictureFrame(average))
    })

    it('never outlines a WIMFOV group, even with an average at hand', () => {
        const series = groupOf('wimfov', wimfovBeyond, { ok: true, value: average })

        expect(series.rendered).toBeUndefined()
        expect(series.renderedNote).toBe('')
        expect(series.unitDifference).toBeNull()
    })

    it.each([
        ['while it loads', null, "Beyond: loading the model's average rendered field of view…"],
        [
            'when it fails',
            { ok: false, error: 'network' } as const,
            "Beyond: the model's average rendered field of view couldn't be loaded. Try again in a moment",
        ],
        ['when the model has none', { ok: true, value: null } as const, 'Beyond: no average yet, as it needs a FOV Atlas measure without driver tuning'],
    ])('says why there is no outline %s', (_description, loaded, note) => {
        const series = groupOf('atlas', atlasBeyond, loaded)

        expect(series.rendered).toBeUndefined()
        expect(series.renderedNote).toBe(note)
    })

    it('draws a group only through its mean', () => {
        const combined = combinedOf('vrhp', vrhpBeyond)
        const series = aggregateSeries({ words, key: 'beyond', name: 'Beyond', colour: 1, combined, seeText: '', tool: 'vrhp', average: null, filterGazes: [] })

        expect([series.label, series.measures, series.drawn]).toEqual(['Beyond · mean (n=1)', null, null])
        expect([series.meanLabel, series.meanMeasures]).toEqual(['Beyond · mean (n=1)', meanShapeOf(combined.stats)])
    })

    it('says when no measure matches, or when the figures could not be loaded', () => {
        const options = { words, key: 'beyond', name: 'Beyond', colour: 1, seeText: '', tool: 'atlas', average: null, filterGazes: [] } as const
        const empty = aggregateSeries({ ...options, combined: { count: 0, stats: { left: {}, right: {}, figures: {}, leaders: {} } } })

        expect([empty.label, empty.measures, empty.meanMeasures, empty.meanLabel]).toEqual(['Beyond · no matching measure', null, null, ''])
        expect(aggregateSeries({ ...options, combined: null }).label).toBe("Beyond · couldn't load")
    })

    it('takes the one gaze the filters let in, mixed when they let in more than one or every gaze', () => {
        const gazeOf = (filterGazes: readonly Gaze[]) => groupOf('vrhp', vrhpBeyond, null, filterGazes).gaze

        expect([gazeOf(['fixed']), gazeOf(['fixed', 'free']), gazeOf([])]).toEqual(['fixed', 'mixed', 'mixed'])
    })
})

describe('measureSeries', () => {
    it('outlines a single measure with what its own headset reported', () => {
        const series = measureSeries({
            words,
            key: '7',
            label: 'someone · issue #7',
            name: 'someone #7',
            colour: 2,
            seeText: 'it',
            submission: atlasBeyond,
        })

        expect(series.rendered).toEqual(renderedFrameOf(atlasBeyond))
        expect(series.renderedNote).toBe('someone #7: read from the headset while measuring')
        expect([series.meanMeasures, series.meanLabel, series.drawn]).toEqual([null, '', null])
    })

    it('names the measure it draws, and carries its gaze', () => {
        const drawn = { issue: 7, author: 'someone' }
        const series = measureSeries({ words, key: '7', label: 'Beyond', name: 'Beyond', colour: 2, seeText: 'it', submission: atlasBeyond, drawn })

        expect([series.drawn, series.gaze]).toEqual([drawn, atlasBeyond.gaze])
    })

    it.each([
        [vrhpBeyond, 'you: the link gives only totals, no outline'],
        [wimfovBeyond, 'you: not recorded with this measure'],
    ])('words where a measure’s outline comes from', (submission, note) => {
        const series = measureSeries({
            words,
            key: '-1',
            label: 'you',
            name: 'you',
            colour: 3,
            dashed: true,
            seeText: 'your measure',
            submission,
        })

        expect([series.renderedNote, series.dashed]).toEqual([note, true])
    })
})

describe('withAverageBeside', () => {
    const loaded = { ok: true, value: average } as const
    const measureOf = (submission: typeof atlasBeyond) =>
        measureSeries({ words, key: '7', label: 'someone · issue #7', name: 'someone #7', colour: 2, seeText: 'it', submission, average: loaded })
    const tuned = { ...atlasBeyond, tuning: { ...atlasBeyond.tuning, driverTuned: true } }
    const ceiling = atlasBeyond.ceiling.source === 'measured' ? atlasBeyond.ceiling : null
    const off = ceiling === null ? atlasBeyond : { ...atlasBeyond, ceiling: { ...ceiling, left: { ...ceiling.left, left: ceiling.left.left + 6 } } }
    const group = { ...groupOf('atlas', atlasBeyond, loaded), outlineAlone: true }

    it('tells a headset at stock within its model’s average from one tuned or off', () => {
        expect([measureOf(atlasBeyond), measureOf(wimfovBeyond), measureOf(tuned), measureOf(off)].map((series) => series.standsForModel))
            .toEqual([true, true, false, false])
        expect([group.outlineKind, measureOf(atlasBeyond).outlineKind]).toEqual(['average', 'own'])
    })

    it('keeps the model’s average beside measures while it stands for one of them', () => {
        expect(withAverageBeside(group, [measureOf(tuned), measureOf(atlasBeyond)])[0]).toBe(group)
        expect(withAverageBeside(group, [])).toEqual([group])
    })

    it('leaves out the model’s average when every measure beside it is tuned or off', () => {
        const [shownGroup] = withAverageBeside(group, [measureOf(tuned), measureOf(off)])

        expect([shownGroup?.rendered, shownGroup?.renderedNote, shownGroup?.unitDifference, shownGroup?.outlineAlone]).toEqual([undefined, '', null, false])
    })
})
