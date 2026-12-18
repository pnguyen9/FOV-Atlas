import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { messages } from '../../src/i18n/generated/en'
import { aggregateSeries, measureSeries, type RadarSeries } from '../../src/components/radar/radarSeries'
import { shapeFigureLines, type ShapeFigureLine, type ShapeFigureOptions } from '../../src/pages/radar/shapeFigures'
import { useShapeFigures } from '../../src/pages/radar/useShapeFigures'
import { combineCells, type Combined } from '../../src/lib/fovStats'
import { aggregatePages } from '../../src/lib/storeAggregation'
import { emptyPage } from '../../src/lib/storeSchema'
import { withEntry } from '../../src/lib/storeUpdates'
import type { Submission } from '../../src/lib/submission'
import { atlasBeyond, testHmdQuest, vrhpBeyond, vrhpBeyondThird, vrhpIndex } from './siteFixtures'
import { freshVisitState, runInVisit } from './visitState'

const words = messages.radar.series

const measureOf = (key: string, name: string, colour: number, submission: Submission): RadarSeries =>
    measureSeries({ words, key, label: name, name, colour, seeText: name, submission })

const combinedOf = (submissions: readonly Submission[]): Combined => {
    const [first] = submissions

    if (first === undefined) throw new Error('no submission')
    const page = submissions.reduce(
        (built, submission, submissionIndex) => withEntry(built, submissionIndex + 1, { author: 'someone', submission }),
        emptyPage(first.tool, first.headset, 0),
    )

    return combineCells(aggregatePages(first.tool, first.headset, [page]), { eyeDepth: [], noseBridge: [], tuning: [], gaze: [] })
}

const groupOf = (key: string, name: string, colour: number, combined: Combined | null): RadarSeries =>
    aggregateSeries({ words, key, name, colour, combined, seeText: name, tool: 'vrhp', average: null, filterGazes: [] })

const linesOf = (overrides: Partial<ShapeFigureOptions>): ShapeFigureLine[] =>
    shapeFigureLines({ tool: 'vrhp', series: [], showMean: false, labels: messages.radar.shapeFigures.labels, ...overrides })

/** Each line as its name, then each figure's label and value. */
const textOf = (lines: readonly ShapeFigureLine[]): string[][] =>
    lines.map((line) => [line.name, ...line.figures.map((figure) => `${figure.label} ${figure.value}`)])

describe('shapeFigureLines', () => {
    it('has no line while nothing is selected', () => {
        expect(linesOf({})).toEqual([])
    })

    it('gives each drawn measure its own width, height and diagonal, in the series order and colours', () => {
        const lines = linesOf({ series: [measureOf('7', 'Bigscreen Beyond 2', 2, vrhpBeyond), measureOf('9', 'Valve Index', 1, vrhpIndex)] })

        expect(lines.map((line) => [line.key, line.colourClass])).toEqual([
            ['7', 'series-2'],
            ['9', 'series-1'],
        ])
        expect(textOf(lines)).toEqual([
            ['Bigscreen Beyond 2', 'Width 109.2°', 'Height 96.9°', 'Width L / R 97.0° / 95.8°', 'Height L / R 96.9° / 96.7°', 'Outer corner 59.0°'],
            ['Valve Index', 'Width 116.0°', 'Height 102.0°', 'Width L / R 103.0° / 103.0°', 'Height L / R 102.0° / 102.0°', 'Outer corner 62.0°'],
        ])
    })

    it('gives both eyes’ width, height and corner-to-corner diagonal for the tools measuring from the head', () => {
        expect(textOf(linesOf({ tool: 'atlas', series: [measureOf('3', 'Bigscreen Beyond 2', 1, atlasBeyond)] }))).toEqual([
            ['Bigscreen Beyond 2', 'Width 106.0°', 'Height 93.0°', 'Diagonal 100.0°'],
        ])
    })

    it('leaves out the diagonal for a tool that measures no diagonal', () => {
        expect(textOf(linesOf({ tool: 'testhmd', series: [measureOf('5', 'Meta Quest 2', 1, testHmdQuest)] }))).toEqual([
            ['Meta Quest 2', 'Width 100.0°', 'Height 94.0°'],
        ])
    })

    it('shows a group’s mean shape only while the radar draws the means, under the mean’s legend text', () => {
        const group = groupOf('bigscreen-beyond-2', 'Bigscreen Beyond 2', 3, combinedOf([vrhpBeyond, vrhpBeyondThird]))
        const highest = measureOf('7', 'Bigscreen Beyond 2', 4, vrhpBeyond)

        expect(linesOf({ series: [group, highest] }).map((line) => line.key)).toEqual(['7'])
        const lines = linesOf({ series: [group, highest], showMean: true })

        expect(lines.map((line) => [line.key, line.colourClass])).toEqual([
            ['bigscreen-beyond-2:mean', 'series-3'],
            ['7', 'series-4'],
        ])
        expect(textOf(lines)[0]).toEqual([
            'Bigscreen Beyond 2 · mean (n=2)',
            'Width 107.6°',
            'Height 95.5°',
            'Width L / R 95.5° / 94.9°',
            'Height L / R 95.5° / 95.3°',
            'Outer corner 58.0°',
        ])
    })

    it('has no line for a headset with no shape on the radar', () => {
        const unmatched = groupOf('valve-index', 'Valve Index', 2, combinedOf([vrhpIndex]))
        const failed = groupOf('meta-quest-3', 'Meta Quest 3', 3, null)
        const lines = linesOf({
            series: [{ ...unmatched, meanMeasures: null }, failed, measureOf('7', 'Bigscreen Beyond 2', 1, vrhpBeyond)],
            showMean: true,
        })

        expect(lines.map((line) => line.name)).toEqual(['Bigscreen Beyond 2'])
    })

    it('marks a figure the shape lacks with a dash', () => {
        const halfMeasured: Submission = { ...testHmdQuest, measures: { left: { left: 50 }, right: { right: 50 } } }

        expect(textOf(linesOf({ tool: 'testhmd', series: [measureOf('5', 'Meta Quest 2', 1, halfMeasured)] }))).toEqual([
            ['Meta Quest 2', 'Width 100.0°', 'Height —'],
        ])
    })
})

describe('useShapeFigures', () => {
    it('follows the tool, the series and the radar’s mean setting', () => {
        const visit = freshVisitState()
        const tool = ref<'vrhp' | null>(null)
        const group = groupOf('bigscreen-beyond-2', 'Bigscreen Beyond 2', 3, combinedOf([vrhpBeyond, vrhpBeyondThird]))
        const series = ref<RadarSeries[]>([group])
        const { result: shapeFigures, scope } = runInVisit(visit, () => useShapeFigures({ tool: () => tool.value, series: () => series.value }))

        expect(shapeFigures.value).toEqual([])
        tool.value = 'vrhp'
        expect(shapeFigures.value).toEqual([])
        visit.compareState.radar.showMean = true
        expect(shapeFigures.value.map((line) => line.key)).toEqual(['bigscreen-beyond-2:mean'])
        series.value = [group, measureOf('7', 'Bigscreen Beyond 2', 4, vrhpBeyond)]
        expect(shapeFigures.value.map((line) => line.key)).toEqual(['bigscreen-beyond-2:mean', '7'])
        scope.stop()
    })
})
