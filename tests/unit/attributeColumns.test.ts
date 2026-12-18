import { describe, expect, it } from 'vitest'
import { messages } from '../../src/i18n/generated/en'
import { attributeCellsOf } from '../../src/pages/measures/attributeColumns'
import { vrhpBeyond } from './siteFixtures'

const tuned = { ...vrhpBeyond, tuning: { physicallyModded: true, driverTuned: false, details: 'Lenses moved 2 mm closer' }, ipd: null }

describe('attributeCellsOf', () => {
    it('words each attribute in table order, with the face fit’s hint on hover', () => {
        expect(attributeCellsOf(vrhpBeyond, messages, true)).toEqual([
            { id: 'eyeDepth', text: 'Almost flush', className: 'text-cell', hint: messages.measureLabels.eyeDepthHints['almost-flush'] },
            { id: 'noseBridge', text: 'In between', className: 'text-cell', hint: messages.measureLabels.noseBridgeHints['in-between'] },
            { id: 'tuning', text: 'Stock', className: 'text-cell long-text', details: undefined },
            { id: 'gaze', text: 'Stared ahead', className: 'text-cell' },
            { id: 'ipd', text: '65 mm' },
        ])
    })

    it('shows the tuning details below the tuning only where asked, and a dash for an IPD not given', () => {
        const cells = (tuningDetails: boolean): unknown[] => attributeCellsOf(tuned, messages, tuningDetails).slice(2).filter((cell) => cell.id !== 'gaze')

        expect(cells(true)).toEqual([
            { id: 'tuning', text: 'Physically modded', className: 'text-cell long-text', details: 'Lenses moved 2 mm closer' },
            { id: 'ipd', text: '—' },
        ])
        expect(cells(false)).toEqual([
            { id: 'tuning', text: 'Physically modded', className: 'text-cell', details: undefined },
            { id: 'ipd', text: '—' },
        ])
    })
})
