import { describe, expect, it } from 'vitest'
import { messages } from '../../src/i18n/generated/en'
import { emptyDraft } from '../../src/lib/measureDraft'
import { summaryRows } from '../../src/pages/addMeasure/reviewSummary'

describe('summaryRows', () => {
    it('lists every answer in the form’s order, in words', () => {
        const draft = {
            ...emptyDraft(),
            tool: 'testhmd',
            brand: 'other',
            headset: 'other',
            otherHeadsetName: 'Boba 3',
            eyeDepth: 'almost-flush',
            noseBridge: 'low',
            physicallyModded: true,
            tuningDetails: ' Large ',
            gaze: 'free',
            ipd: ' 63.5 ',
            facialInterface: 'stock',
            note: 'Twice',
        } as const

        expect(summaryRows(messages, draft).map((row) => [row.field, row.label, row.answer])).toEqual([
            ['tool', 'Tool', 'TestHMD'],
            ['headset', 'Headset', 'Boba 3 (not listed yet)'],
            ['eyeDepth', 'Eyes vs brow', 'Almost flush'],
            ['noseBridge', 'Nose bridge', 'Low'],
            ['physicallyModded', 'Physically modded', 'Yes'],
            ['driverTuned', 'Driver tuned', 'No'],
            ['tuningDetails', 'Tuning details', 'Large'],
            ['gaze', 'Gaze', 'Looked around'],
            ['ipd', 'Lens IPD', '63.5 mm'],
            ['facialInterface', 'Facial interface and cushion', 'stock'],
            ['note', 'Note', 'Twice'],
        ])
    })

    it('leaves out the questions not answered yet, and names a catalog headset', () => {
        const draft = { ...emptyDraft(), brand: 'HTC', headset: 'htc-vive', note: '  ' }

        expect(summaryRows(messages, draft)).toEqual([
            { field: 'headset', label: 'Headset', answer: 'HTC Vive' },
            { field: 'physicallyModded', label: 'Physically modded', answer: 'No' },
            { field: 'driverTuned', label: 'Driver tuned', answer: 'No' },
        ])
    })
})
