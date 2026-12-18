import { describe, expect, it } from 'vitest'
import { directionRowsOf, figureRowsOf, renderedAverageRowsOf } from '../../src/pages/headset/statsRows'
import type { RenderedAverage } from '../../src/lib/renderedAverage'
import { formatVersion, type CellStats } from '../../src/lib/storeSchema'
import { messages } from '../../src/i18n/generated/en'

/** Two measures of 50° and 54°: mean 52°, spread 2°. */
const twoMeasures = { count: 2, sum: 104, sumsq: 50 * 50 + 54 * 54, max: 54 }
const oneMeasure = { count: 1, sum: 40, sumsq: 1600, max: 40 }

const stats: CellStats = {
    left: { left: twoMeasures, up: oneMeasure },
    right: { left: oneMeasure },
    figures: { overlap: oneMeasure, horizontal: twoMeasures },
    leaders: {},
}

describe('directionRowsOf', () => {
    it('gives each direction either eye has, in order, with a dash for the eye without it', () => {
        expect(directionRowsOf(stats, messages.formatCount)).toEqual([
            { direction: 'up', cells: ['40.0°', '0.0°', '40.0°', '1', '—', '—', '—', '—'] },
            { direction: 'left', cells: ['52.0°', '2.0°', '54.0°', '2', '40.0°', '0.0°', '40.0°', '1'] },
        ])
    })
})

describe('figureRowsOf', () => {
    it('gives the figures the stats carry, in the listed order', () => {
        expect(figureRowsOf(stats, messages.formatCount)).toEqual([
            { figure: 'horizontal', cells: ['52.0°', '2.0°', '54.0°', '2'] },
            { figure: 'overlap', cells: ['40.0°', '0.0°', '40.0°', '1'] },
        ])
    })

    it('writes the count as a number of the language', () => {
        const manyMeasures = { count: 1200, sum: 1200 * 40, sumsq: 1200 * 1600, max: 40 }

        expect(figureRowsOf({ ...stats, figures: { overlap: manyMeasures } }, messages.formatCount)).toEqual([
            { figure: 'overlap', cells: ['40.0°', '0.0°', '40.0°', '1,200'] },
        ])
    })
})

describe('renderedAverageRowsOf', () => {
    it('shows one figure for a range whose units agree', () => {
        const average: RenderedAverage = {
            version: formatVersion,
            headset: 'valve-index',
            count: 2,
            values: {
                horizontal: { count: 2, sum: 220, sumsq: 108 * 108 + 112 * 112, min: 108, max: 112 },
                overlap: { count: 2, sum: 180, sumsq: 2 * 90 * 90, min: 90, max: 90 },
            },
        }

        expect(renderedAverageRowsOf(average, messages)).toEqual([
            { name: 'horizontal', meanAndSpread: '110.0° ± 2.0°', count: '2', range: '108.0° to 112.0°' },
            { name: 'overlap', meanAndSpread: '90.0° ± 0.0°', count: '2', range: '90.0°' },
        ])
    })
})
