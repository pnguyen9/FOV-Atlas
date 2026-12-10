import { describe, expect, it } from 'vitest'
import { messages } from '../../src/i18n/generated/en'
import { measureDetailsOf } from '../../src/pages/contributor/measureDetails'
import { atlasBeyondTuned, vrhpBeyond } from './siteFixtures'

describe('measureDetailsOf', () => {
    it('names each piece of the measurer’s own text, in the form’s order', () => {
        const written = { ...vrhpBeyond, reportedHeadset: 'Beyond', tuning: { ...vrhpBeyond.tuning, details: 'Thinner cushion' }, note: 'Glasses off' }

        expect(measureDetailsOf(written, 'Bigscreen Beyond 2', messages)).toEqual([
            { field: 'tuningDetails', label: 'Tuning details', text: 'Thinner cushion' },
            { field: 'reportedHeadset', label: 'Named by the tool', text: 'Beyond' },
            { field: 'facialInterface', label: 'Facial interface and cushion', text: 'Studioform 3 mm cushion' },
            { field: 'note', label: 'Note', text: 'Glasses off' },
        ])
    })

    it('leaves out empty fields and a tool’s name matching the catalogue’s, so a measure may have none', () => {
        expect(measureDetailsOf(atlasBeyondTuned, 'Bigscreen Beyond 2', messages).map((detail) => detail.field)).toEqual(['tuningDetails', 'facialInterface'])
        const blank = { ...vrhpBeyond, reportedHeadset: 'BIGSCREEN BEYOND 2', facialInterface: '  ', note: '' }

        expect(measureDetailsOf(blank, 'Bigscreen Beyond 2', messages)).toEqual([])
    })

    it('keeps the sender’s text as it was written, markup included', () => {
        const markup = '<img src=x onerror="alert(1)"> & <b>bold</b>'

        expect(measureDetailsOf({ ...vrhpBeyond, note: markup }, 'Bigscreen Beyond 2', messages).at(-1)?.text).toBe(markup)
    })
})
