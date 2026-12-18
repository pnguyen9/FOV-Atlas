import { describe, expect, it } from 'vitest'
import { decodeMeasure, measureFieldsOf, type MeasureFields } from '../../src/lib/issueMeasure'
import { vrhpResultsPage } from '../../src/lib/vrhpLink'
import { wimfovResultLink } from '../../src/lib/wimfov'
import { atlasSubmission, encodeVrhpPayload, wimfovPage, wimfovPoints, wimfovResultId } from './fixtures'

describe('measureFieldsOf', () => {
    const measures = atlasSubmission.measures

    it.each([
        ['a VR Headset Picker link', { kind: 'vrhp', results: 'BAeG' }, { measure: `${vrhpResultsPage}?results=BAeG`, 'wimfov-link': '' }],
        ['a value no VR Headset Picker link carries', { kind: 'vrhp', results: 'BA+G' }, { measure: 'BA+G', 'wimfov-link': '' }],
        ['a WIMFOV read-only link', { kind: 'wimfov-link', resultId: wimfovResultId }, { measure: '', 'wimfov-link': wimfovResultLink(wimfovResultId) }],
        ['TestHMD’s two figures', { kind: 'testhmd', horizontal: 104, vertical: 95.5 }, { measure: '{"horizontal":104,"vertical":95.5}', 'wimfov-link': '' }],
        ['typed angles', { kind: 'typed', measures }, { measure: JSON.stringify({ left: measures.left, right: measures.right }), 'wimfov-link': '' }],
    ] as const)('carries %s', (_description, measure, expected) => {
        expect(measureFieldsOf(measure)).toEqual(expected)
    })
})

describe('decodeMeasure', () => {
    const fieldsOf = (measure: string, wimfovLink = ''): MeasureFields => ({ measure, 'wimfov-link': wimfovLink })
    const typed = JSON.stringify({ left: atlasSubmission.measures.left, right: atlasSubmission.measures.right })

    it('reads typed angles back as they were written', () => {
        const result = decodeMeasure('vrhp', measureFieldsOf({ kind: 'typed', measures: atlasSubmission.measures }), undefined)

        expect(result.ok && result.decoded.measures).toEqual(atlasSubmission.measures)
    })

    it('reads a WIMFOV read-only link from the fetched result page', () => {
        const result = decodeMeasure('wimfov', fieldsOf('', wimfovResultLink(wimfovResultId)), wimfovPage())

        expect(result.ok && result.decoded.provenance).toEqual({ input: 'link', linkData: wimfovResultId })
    })

    it.each([
        ['an over-long measure', 'vrhp', fieldsOf('x'.repeat(4097)), 'measure-invalid'],
        ['a WIMFOV link given for another tool', 'vrhp', fieldsOf(typed, wimfovResultLink(wimfovResultId)), 'wimfov-link-wrong-tool'],
        ['an empty measure', 'testhmd', fieldsOf(''), 'measure-missing'],
        ['nothing given for WIMFOV', 'wimfov', fieldsOf(''), 'measure-missing'],
        ['a FOV Atlas measure of the wrong shape', 'atlas', fieldsOf('{"left":{}}'), 'measure-invalid'],
        ['typed angles of the wrong shape', 'vrhp', fieldsOf('{"left":1}'), 'measure-invalid'],
        ['a broken VR Headset Picker link', 'vrhp', fieldsOf('!'), 'vrhp-no-results-parameter'],
        ['TestHMD figures of the wrong shape', 'testhmd', fieldsOf('{"horizontal":104}'), 'measure-invalid'],
        ['TestHMD figures out of range', 'testhmd', fieldsOf('{"horizontal":104,"vertical":-1}'), 'testhmd-out-of-range'],
    ] as const)('rejects %s', (_description, tool, fields, error) => {
        expect(decodeMeasure(tool, fields, undefined)).toEqual({ ok: false, error })
    })

    it('rejects a WIMFOV link whose result page was not fetched, or that disagrees with the pasted points', () => {
        const link = wimfovResultLink(wimfovResultId)

        expect(decodeMeasure('wimfov', fieldsOf('', link), undefined)).toEqual({ ok: false, error: 'wimfov-page-unavailable' })
        expect(decodeMeasure('wimfov', fieldsOf(wimfovPoints.replace(/^\d+/, '1'), link), wimfovPage())).toEqual({ ok: false, error: 'wimfov-mismatch' })
    })

    it('reads a VR Headset Picker link with its rendered totals', () => {
        const result = decodeMeasure('vrhp', fieldsOf(encodeVrhpPayload()), undefined)

        expect(result.ok && result.decoded.ceiling.source).toBe('link')
    })
})
