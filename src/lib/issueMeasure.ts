/**
 * The Measure and WIMFOV read-only link fields of a submission issue: how each tool's values are
 * written into them, and how they are decoded and checked again when the issue is read back.
 */

import { parseJson, isPlainObject, matches, oneOf } from './json.ts'
import {
    backgrounds,
    cornerMaskStates,
    isEyeShape,
    isMeasuredCeilingShape,
    unnamedBackground,
    type Background,
    type Ceiling,
    type CornerMask,
    type EyeMeasures,
    type Provenance,
    type Tool,
} from './submission.ts'
import { testHmdMeasures, type TestHmdTotals } from './testHmd.ts'
import { decodeVrhpLink, extractResultsParameter, vrhpResultsLink, type VrhpDecodeError } from './vrhpLink.ts'
import {
    formatWimfovPoints,
    parseWimfovLink,
    parseWimfovPage,
    parseWimfovPoints,
    wimfovResultLink,
    type WimfovError,
} from './wimfov.ts'

const maximumMeasureLength = 4096

export type MeasureError =
    | 'measure-missing'
    | 'measure-invalid'
    | 'wimfov-link-wrong-tool'
    | 'wimfov-page-unavailable'
    | 'wimfov-mismatch'
    | 'testhmd-out-of-range'
    | `vrhp-${VrhpDecodeError}`
    | WimfovError

/** The issue's Measure field and WIMFOV read-only link field. */
export interface MeasureFields {
    readonly measure: string
    readonly 'wimfov-link': string
}

/** A typed measure: each eye's angles by direction. */
const isTypedShape = matches({ left: isEyeShape, right: isEyeShape })

/** The rendered field of view a FOV Atlas measure read, or null when it read none. */
const isAtlasCeilingShape = (value: unknown): boolean => value === null || isMeasuredCeilingShape(value)

const isAtlasShape = matches({
    left: isEyeShape,
    right: isEyeShape,
    ceiling: isAtlasCeilingShape,
    cornerMask: oneOf(cornerMaskStates),
    background: oneOf(backgrounds),
})

/** TestHMD's two figures; their ranges are `testHmdMeasures`' to check. */
const anyValue = (): boolean => true
const isTestHmdShape = matches({ horizontal: anyValue, vertical: anyValue })

export interface DecodedMeasure {
    readonly measures: EyeMeasures
    readonly ceiling: Ceiling
    readonly cornerMask: CornerMask
    readonly background: Background
    readonly provenance: Provenance
    readonly reportedHeadset: string
}
export type MeasureResult = { readonly ok: true; readonly decoded: DecodedMeasure } | { readonly ok: false; readonly error: MeasureError }

const failure = (error: MeasureError): MeasureResult => ({ ok: false, error })
const noCeiling = { ceiling: { source: 'none' }, cornerMask: 'unknown', background: 'unknown', reportedHeadset: '' } as const

function typedMeasure(parsed: unknown): MeasureResult {
    if (!isTypedShape(parsed)) return failure('measure-invalid')
    const { left, right } = parsed as EyeMeasures

    return { ok: true, decoded: { measures: { left, right }, ...noCeiling, provenance: { input: 'typed', linkData: null } } }
}

interface AtlasMeasureShape extends EyeMeasures {
    readonly ceiling: Omit<Extract<Ceiling, { source: 'measured' }>, 'source'> | null
    readonly cornerMask: CornerMask
    readonly background: Background
}

function atlasMeasure(text: string): MeasureResult {
    const written = parseJson(text)
    // An issue written before the background was recorded names none.
    const parsed = isPlainObject(written) ? { background: unnamedBackground('atlas'), ...written } : written

    if (!isAtlasShape(parsed)) return failure('measure-invalid')
    const { left, right, ceiling: read, cornerMask, background } = parsed as AtlasMeasureShape
    const ceiling: Ceiling = read === null ? { source: 'none' } : { source: 'measured', ...read }
    const input = ceiling.source === 'measured' ? 'measured' : 'typed'

    return {
        ok: true,
        decoded: { measures: { left, right }, ceiling, cornerMask, background, provenance: { input, linkData: null }, reportedHeadset: '' },
    }
}

function vrhpMeasure(text: string): MeasureResult {
    if (text.startsWith('{')) return typedMeasure(parseJson(text))
    const result = decodeVrhpLink(text)

    if (!result.ok) return failure(`vrhp-${result.error}`)
    const { left, right, rendered, headsetName } = result.measure
    // Head frame: the left eye's temporal edge is on the left, the right eye's on the right.
    const measures = {
        left: { left: left.temporal, right: left.nasal, up: left.up, down: left.down, 'down-left': left.diagonal },
        right: { left: right.nasal, right: right.temporal, up: right.up, down: right.down, 'up-right': right.diagonal },
    }

    return {
        ok: true,
        decoded: {
            measures,
            ceiling: rendered === null ? { source: 'none' } : { source: 'link', totals: rendered },
            cornerMask: 'unknown',
            background: 'unknown',
            provenance: { input: 'link', linkData: extractResultsParameter(text) },
            reportedHeadset: headsetName,
        },
    }
}

/** Pasted points, typed angles, or nothing; the pasted form keeps WIMFOV's own text layout. */
function wimfovPastedMeasure(text: string): MeasureResult {
    const parsed = text.startsWith('{') ? parseJson(text) : undefined

    if (isPlainObject(parsed) && !Object.hasOwn(parsed, 'points')) return typedMeasure(parsed)
    const pasted = parseWimfovPoints(text)

    if (!pasted.ok) return failure(pasted.error)
    return { ok: true, decoded: { measures: pasted.measures, ...noCeiling, provenance: { input: 'paste', linkData: null } } }
}

function sameMeasures(first: EyeMeasures, second: EyeMeasures): boolean {
    const canonical = ({ left, right }: EyeMeasures): string =>
        JSON.stringify([left, right].map((eye) => Object.entries(eye).sort(([one], [other]) => one.localeCompare(other))))

    return canonical(first) === canonical(second)
}

function wimfovMeasure(text: string, linkText: string, page: string | undefined): MeasureResult {
    if (linkText === '') return text === '' ? failure('measure-missing') : wimfovPastedMeasure(text)
    const link = parseWimfovLink(linkText)

    if (!link.ok) return failure(link.error)

    if (page === undefined) return failure('wimfov-page-unavailable')
    const fetched = parseWimfovPage(page, link.resultId)

    if (!fetched.ok) return failure(fetched.error)

    if (text !== '') {
        // Both given: they must be the same result, or one of them was pasted by mistake.
        const pasted = wimfovPastedMeasure(text)

        if (!pasted.ok) return pasted

        if (!sameMeasures(pasted.decoded.measures, fetched.measures)) return failure('wimfov-mismatch')
    }
    return {
        ok: true,
        decoded: {
            measures: fetched.measures,
            ...noCeiling,
            provenance: { input: 'link', linkData: link.resultId },
            reportedHeadset: fetched.model,
        },
    }
}

function testHmdMeasure(text: string): MeasureResult {
    const parsed = parseJson(text)

    if (!isTestHmdShape(parsed)) return failure('measure-invalid')
    const { horizontal, vertical } = parsed as Readonly<Record<keyof TestHmdTotals, unknown>>
    const result = testHmdMeasures(horizontal, vertical)

    if (!result.ok) return failure(result.error)
    return { ok: true, decoded: { measures: result.measures, ...noCeiling, provenance: { input: 'typed', linkData: null } } }
}

/**
 * Reads a tool's values back from the Measure and WIMFOV read-only link fields. `wimfovPage` is
 * the fetched result page a WIMFOV read-only link points to, when there is one.
 */
export function decodeMeasure(tool: Tool, fields: MeasureFields, wimfovPage: string | undefined): MeasureResult {
    const text = fields.measure

    if (text.length > maximumMeasureLength) return failure('measure-invalid')

    if (tool !== 'wimfov' && fields['wimfov-link'] !== '') return failure('wimfov-link-wrong-tool')

    if (tool === 'wimfov') return wimfovMeasure(text, fields['wimfov-link'], wimfovPage)

    if (text === '') return failure('measure-missing')

    if (tool === 'atlas') return atlasMeasure(text)

    if (tool === 'vrhp') return vrhpMeasure(text)
    return testHmdMeasure(text)
}

/** What a FOV Atlas measure records, as its issue carries it. */
type AtlasIssueMeasure = Pick<DecodedMeasure, 'measures' | 'ceiling' | 'cornerMask' | 'background'>

/** The Measure field of a FOV Atlas issue: the values, the rendered field of view read with them, the corner mask and the background. */
function atlasMeasureText({ measures, ceiling, cornerMask, background }: AtlasIssueMeasure): string {
    return JSON.stringify({
        left: measures.left,
        right: measures.right,
        ceiling: ceiling.source === 'measured' ? { left: ceiling.left, right: ceiling.right, canting: ceiling.canting } : null,
        cornerMask,
        background,
    })
}

/**
 * What the Measure and WIMFOV read-only link fields carry, per way a tool's values arrive: a FOV
 * Atlas measure, a VR Headset Picker link's `results` value (written as the full share link), a WIMFOV read-only link's result id
 * or pasted points, TestHMD's two figures, or angles typed by hand.
 */
export type IssueMeasure =
    | { readonly kind: 'atlas'; readonly measure: AtlasIssueMeasure }
    | { readonly kind: 'vrhp'; readonly results: string }
    | { readonly kind: 'wimfov-link'; readonly resultId: string }
    | { readonly kind: 'wimfov-points'; readonly measures: EyeMeasures }
    | ({ readonly kind: 'testhmd' } & TestHmdTotals)
    | { readonly kind: 'typed'; readonly measures: EyeMeasures }

/** The Measure and WIMFOV read-only link fields of an issue, as `submissionFromFields` reads them back. */
export function measureFieldsOf(measure: IssueMeasure): MeasureFields {
    switch (measure.kind) {
        case 'atlas':
            return { measure: atlasMeasureText(measure.measure), 'wimfov-link': '' }
        // The full share link, which GitHub shows as a link; a value no link can carry stays bare and fails the checks.
        case 'vrhp':
            return { measure: vrhpResultsLink(measure.results) ?? measure.results, 'wimfov-link': '' }
        case 'wimfov-link':
            return { measure: '', 'wimfov-link': wimfovResultLink(measure.resultId) }
        case 'wimfov-points':
            return { measure: formatWimfovPoints(measure.measures), 'wimfov-link': '' }
        case 'testhmd':
            return { measure: JSON.stringify({ horizontal: measure.horizontal, vertical: measure.vertical }), 'wimfov-link': '' }
        case 'typed':
            return { measure: JSON.stringify({ left: measure.measures.left, right: measure.measures.right }), 'wimfov-link': '' }
    }
}
