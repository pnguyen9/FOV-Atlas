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
    expect(summaryRows(messages, draft).map((row) => [row.field, row.answer])).toEqual([
      ['tool', 'TestHMD'],
      ['headset', 'Boba 3 (not listed yet)'],
      ['eyeDepth', 'Almost flush'],
      ['noseBridge', 'Low'],
      ['physicallyModded', 'Yes'],
      ['driverTuned', 'No'],
      ['tuningDetails', 'Large'],
      ['gaze', 'Looked around'],
      ['ipd', '63.5 mm'],
      ['facialInterface', 'stock'],
      ['note', 'Twice'],
    ])
  })

  it('leaves out the questions not answered yet, and names a catalog headset', () => {
    const draft = { ...emptyDraft(), brand: 'HTC', headset: 'htc-vive', note: '  ' }
    expect(summaryRows(messages, draft)).toEqual([
      { field: 'headset', answer: 'HTC Vive' },
      { field: 'physicallyModded', answer: 'No' },
      { field: 'driverTuned', answer: 'No' },
    ])
  })
})
