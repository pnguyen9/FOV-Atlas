/**
 * The "Add a measure" form for a result from another tool or a measure saved from FOV Atlas, and
 * the "Finish your measure" form after measuring with FOV Atlas: what the visitor has entered so
 * far, the check of each step, and the prefilled GitHub issue or compare-only measure it ends with.
 *
 * Everything entered here is checked with the same parsers the submission Action runs on the
 * issue, so a form that passes here opens an issue the Action accepts. The one exception is a
 * WIMFOV read-only link: its result page sits on another site, which the browser is not allowed
 * to fetch, so only the Action reads it.
 */

import { brandOf, catalogHeadset, modelsOf, otherHeadset } from './headsets.ts'
import { issueUrlOfFields, submissionFromFields, type IssueError, type IssueFields } from './issueForm.ts'
import { measureFieldsOf, type IssueMeasure } from './issueMeasure.ts'
import { oneOf } from './json.ts'
import type { AtlasMeasure } from './measureSession.ts'
import { plainTextProblem } from './plainText.ts'
import {
    headsetProblem,
    ipdProblem,
    ipdRange,
    keptSubmissionProblem,
    textLimits,
    type EyeDepth,
    type EyeMeasures,
    type Gaze,
    type KeptSubmission,
    type NoseBridge,
    type Submission,
} from './submission.ts'
import { testHmdMeasures, testHmdTotals } from './testHmd.ts'
import { decodeVrhpLink, extractResultsParameter, type VrhpDecodeError, type VrhpMeasure } from './vrhpLink.ts'
import { parseWimfovLink, parseWimfovPoints, wimfovOrigin, type WimfovError } from './wimfov.ts'

/** The tools picked in the Tool step. FOV Atlas is not among them: its measure comes from the measuring page. */
export const importTools = ['vrhp', 'wimfov', 'testhmd'] as const
export type ImportTool = (typeof importTools)[number]
/**
 * FOV Atlas comes in from its own measure, with the values already known (see `finishDraft`), and
 * a saved measure of any tool with its values and answers (see `savedDraft`).
 */
export type DraftTool = ImportTool | 'atlas'

export type WimfovInput = 'link' | 'points'

export interface MeasureDraft {
    tool: DraftTool | null
    /** The measure just taken, when finishing a FOV Atlas measure. */
    atlasMeasure: AtlasMeasure | null
    /** A measure saved from FOV Atlas (see `measureFile.ts`), whose values stand in for the Values step. */
    saved: KeptSubmission | null
    vrhpLink: string
    wimfovInput: WimfovInput
    wimfovLink: string
    wimfovPoints: string
    testHmdHorizontal: string
    testHmdVertical: string
    /** A catalog brand, `other` for a model the catalog lacks, or empty before a choice. */
    brand: string
    /** A catalog id, `other`, or empty before a choice. */
    headset: string
    otherHeadsetName: string
    /** The VR Headset Picker `results` value whose headset was last preselected. */
    prefilledFrom: string
    eyeDepth: EyeDepth | null
    noseBridge: NoseBridge | null
    physicallyModded: boolean
    driverTuned: boolean
    tuningDetails: string
    gaze: Gaze | null
    ipd: string
    facialInterface: string
    note: string
}

export function emptyDraft(): MeasureDraft {
    return {
        tool: null,
        atlasMeasure: null,
        saved: null,
        vrhpLink: '',
        wimfovInput: 'link',
        wimfovLink: '',
        wimfovPoints: '',
        testHmdHorizontal: '',
        testHmdVertical: '',
        brand: '',
        headset: '',
        otherHeadsetName: '',
        prefilledFrom: '',
        eyeDepth: null,
        noseBridge: null,
        physicallyModded: false,
        driverTuned: false,
        tuningDetails: '',
        gaze: null,
        ipd: '',
        facialInterface: '',
        note: '',
    }
}

/** The draft of "Finish your measure": tool and values known, everything else still to answer. */
export function finishDraft(measure: AtlasMeasure): MeasureDraft {
    return { ...emptyDraft(), tool: 'atlas', atlasMeasure: measure }
}

/** The draft of a saved measure: its values, and every answer it gives, ready to check again. */
export function savedDraft(saved: KeptSubmission): MeasureDraft {
    const headsetGiven = saved.headset !== ''

    return {
        ...emptyDraft(),
        tool: saved.tool,
        saved,
        brand: headsetGiven ? brandOf(saved.headset) : '',
        headset: saved.headset,
        otherHeadsetName: saved.otherHeadsetName,
        eyeDepth: saved.face?.eyeDepth ?? null,
        noseBridge: saved.face?.noseBridge ?? null,
        physicallyModded: saved.tuning?.physicallyModded ?? false,
        driverTuned: saved.tuning?.driverTuned ?? false,
        tuningDetails: saved.tuning?.details ?? '',
        gaze: saved.gaze,
        ipd: saved.ipd === null ? '' : String(saved.ipd),
        facialInterface: saved.facialInterface,
        note: saved.note,
    }
}

/** Each step of the form by name, as its index among all the steps. */
export const steps = { tool: 0, values: 1, headset: 2, faceFit: 3, setup: 4, review: 5 } as const

export type StepIndex = (typeof steps)[keyof typeof steps]
export const allSteps: readonly StepIndex[] = Object.values(steps)
/** The steps left once the values are known: a FOV Atlas measure just taken, or a saved measure. */
export const finishSteps: readonly StepIndex[] = allSteps.slice(steps.headset)
export const lastStep: StepIndex = steps.review

export type Values =
    | { readonly kind: 'atlas'; readonly measure: AtlasMeasure }
    | { readonly kind: 'vrhp'; readonly measure: VrhpMeasure; readonly results: string }
    | { readonly kind: 'wimfov-link'; readonly resultId: string }
    | { readonly kind: 'wimfov-points'; readonly measures: EyeMeasures }
    | { readonly kind: 'testhmd'; readonly measures: EyeMeasures; readonly horizontal: number; readonly vertical: number }
    | { readonly kind: 'saved'; readonly submission: KeptSubmission }

export type ValuesProblem =
    | 'no-tool'
    | 'empty'
    | 'wimfov-edit-link'
    | 'wimfov-not-a-link'
    | 'testhmd-not-a-number'
    | 'testhmd-out-of-range'
    | `vrhp-${VrhpDecodeError}`
    | WimfovError

export type ValuesResult = { readonly ok: true; readonly values: Values } | { readonly ok: false; readonly problem: ValuesProblem }

const rejectValues = (problem: ValuesProblem): ValuesResult => ({ ok: false, problem })

function vrhpValues(link: string): ValuesResult {
    if (link.trim() === '') return rejectValues('empty')
    const decoded = decodeVrhpLink(link)

    if (!decoded.ok) return rejectValues(`vrhp-${decoded.error}`)
    // A link that decodes always carries its `results` value.
    const results = extractResultsParameter(link) ?? ''

    return { ok: true, values: { kind: 'vrhp', measure: decoded.measure, results } }
}

function wimfovLinkValues(link: string): ValuesResult {
    if (link.trim() === '') return rejectValues('empty')
    const parsed = parseWimfovLink(link)

    if (parsed.ok) return { ok: true, values: { kind: 'wimfov-link', resultId: parsed.resultId } }
    // Any other address on WIMFOV's site may be the private edit link, which must never be posted.
    return rejectValues(URL.parse(link.trim())?.origin === wimfovOrigin ? 'wimfov-edit-link' : 'wimfov-not-a-link')
}

function wimfovPointsValues(points: string): ValuesResult {
    if (points.trim() === '') return rejectValues('empty')
    const parsed = parseWimfovPoints(points)

    return parsed.ok ? { ok: true, values: { kind: 'wimfov-points', measures: parsed.measures } } : rejectValues(parsed.error)
}

const totalPattern = /^\d{1,3}(?:\.\d)?$/

function testHmdValues(horizontalText: string, verticalText: string): ValuesResult {
    const [horizontalTrimmed, verticalTrimmed] = [horizontalText.trim(), verticalText.trim()]

    if (horizontalTrimmed === '' || verticalTrimmed === '') return rejectValues('empty')

    if (!totalPattern.test(horizontalTrimmed) || !totalPattern.test(verticalTrimmed)) return rejectValues('testhmd-not-a-number')
    const [horizontal, vertical] = [Number(horizontalTrimmed), Number(verticalTrimmed)]
    const result = testHmdMeasures(horizontal, vertical)

    if (!result.ok) return rejectValues(result.error)
    return { ok: true, values: { kind: 'testhmd', measures: result.measures, horizontal, vertical } }
}

export function valuesOf(draft: MeasureDraft): ValuesResult {
    if (draft.saved !== null) return { ok: true, values: { kind: 'saved', submission: draft.saved } }

    switch (draft.tool) {
        case null:
            return rejectValues('no-tool')
        case 'atlas':
            return draft.atlasMeasure === null ? rejectValues('empty') : { ok: true, values: { kind: 'atlas', measure: draft.atlasMeasure } }
        case 'vrhp':
            return vrhpValues(draft.vrhpLink)
        case 'wimfov':
            return draft.wimfovInput === 'link' ? wimfovLinkValues(draft.wimfovLink) : wimfovPointsValues(draft.wimfovPoints)
        case 'testhmd':
            return testHmdValues(draft.testHmdHorizontal, draft.testHmdVertical)
    }
}

/** The problems that mean the field is simply not filled in yet. */
const quietValuesProblems = ['no-tool', 'empty'] as const

/** The problems worth telling the visitor about. */
export type ShownValuesProblem = Exclude<ValuesProblem, (typeof quietValuesProblems)[number]>

const isQuietValuesProblem = oneOf(quietValuesProblems)

export const isShownValuesProblem = (problem: ValuesProblem): problem is ShownValuesProblem => !isQuietValuesProblem(problem)

export interface HeadsetChoice {
    readonly headset: string
    /** The name to type in when `headset` is `other`, else empty. */
    readonly otherHeadsetName: string
}

/**
 * The headset a VR Headset Picker link preselects: its id when the catalog has it, else `other`
 * with the link's name, or nothing when the link names no headset this form would accept.
 */
export function headsetChoiceOfVrhpLink({ headsetId, headsetName }: VrhpMeasure): HeadsetChoice | null {
    if (catalogHeadset(headsetId) !== undefined) return { headset: headsetId, otherHeadsetName: '' }
    return headsetProblem(otherHeadset, headsetName) === null ? { headset: otherHeadset, otherHeadsetName: headsetName } : null
}

/**
 * The headset a newly pasted VR Headset Picker link names, preselected once per link so a choice
 * made afterwards is kept.
 */
export function vrhpPrefill(draft: MeasureDraft): Partial<MeasureDraft> | null {
    const result = valuesOf(draft)

    if (!result.ok || result.values.kind !== 'vrhp' || result.values.results === draft.prefilledFrom) return null
    const choice = headsetChoiceOfVrhpLink(result.values.measure)
    const prefilledFrom = result.values.results

    if (choice === null) return { prefilledFrom }
    return { prefilledFrom, brand: brandOf(choice.headset), headset: choice.headset, otherHeadsetName: choice.otherHeadsetName }
}

/**
 * The changes moving from step `from` to step `to` makes to the draft, or null for none: going on
 * from the values step preselects the headset a VR Headset Picker link names.
 */
export function draftOnLeaving(draft: MeasureDraft, from: StepIndex, to: StepIndex): Partial<MeasureDraft> | null {
    return from === steps.values && to > steps.values ? vrhpPrefill(draft) : null
}

/**
 * The answers that change when `brand` is chosen: the headset of a model the catalog lacks, the
 * only model of a brand that has one, or no model yet; any name typed for another model is cleared.
 */
export function withBrand(brand: string): Pick<MeasureDraft, 'brand' | 'headset' | 'otherHeadsetName'> {
    const brandModels = brand === otherHeadset ? [] : modelsOf(brand)
    const onlyModel = brandModels.length === 1 ? (brandModels[0]?.id ?? '') : ''

    return { brand, otherHeadsetName: '', headset: brand === otherHeadset ? otherHeadset : onlyModel }
}

function headsetReady(draft: MeasureDraft): boolean {
    return draft.headset !== '' && headsetProblem(draft.headset, draft.otherHeadsetName) === null
}

/** Why a typed text can't be sent as it is, with the limit a text too long goes past. */
export type TextProblem =
    | { readonly kind: 'too-long'; readonly maximumLength: number }
    | { readonly kind: 'heading-line' }
    | { readonly kind: 'not-plain-text' }

/** A one-line name has no heading line to find. */
export type HeadsetNameProblem = Exclude<TextProblem, { readonly kind: 'heading-line' }>

/** Why the name typed for a model missing from the catalog can't be sent, once something is typed. */
export function headsetNameProblem(draft: MeasureDraft): HeadsetNameProblem | null {
    if (draft.headset !== otherHeadset || draft.otherHeadsetName.trim() === '') return null
    const problem = textProblemOf(draft.otherHeadsetName, textLimits.otherHeadsetName, false)

    return problem === undefined || problem.kind === 'heading-line' ? null : problem
}

const faceReady = (draft: MeasureDraft): boolean => draft.eyeDepth !== null && draft.noseBridge !== null

export type SetupField = 'tuningDetails' | 'ipd' | 'facialInterface' | 'note'

export type SetupProblem = TextProblem | { readonly kind: 'ipd-out-of-range'; readonly minimum: number; readonly maximum: number }

function textProblemOf(text: string, maximumLength: number, multiline: boolean): TextProblem | undefined {
    const problem = plainTextProblem(text, { maximumLength, multiline })

    if (problem === null) return undefined

    if (problem === 'too-long') return { kind: 'too-long', maximumLength }
    return problem === 'heading-line' ? { kind: 'heading-line' } : { kind: 'not-plain-text' }
}

function ipdProblemOf(text: string): SetupProblem | undefined {
    return ipdProblem(text.trim()) === null ? undefined : { kind: 'ipd-out-of-range', minimum: ipdRange.minimum, maximum: ipdRange.maximum }
}

/** The setup fields that can't be sent as they are, with why. */
export function setupProblems(draft: MeasureDraft): Partial<Record<SetupField, SetupProblem>> {
    const problems: [SetupField, SetupProblem | undefined][] = [
        ['tuningDetails', textProblemOf(draft.tuningDetails, textLimits.tuningDetails, false)],
        ['ipd', ipdProblemOf(draft.ipd)],
        ['facialInterface', textProblemOf(draft.facialInterface, textLimits.facialInterface, false)],
        ['note', textProblemOf(draft.note, textLimits.note, true)],
    ]

    return Object.fromEntries(problems.filter(([, problem]) => problem !== undefined))
}

const setupReady = (draft: MeasureDraft): boolean =>
    draft.gaze !== null && Object.keys(setupProblems(draft)).length === 0

/** Whether each step is complete; Review has nothing to fill in. */
export function stepReady(draft: MeasureDraft, step: StepIndex): boolean {
    switch (step) {
        case steps.tool:
            return draft.tool !== null
        case steps.values:
            return valuesOf(draft).ok
        case steps.headset:
            return headsetReady(draft)
        case steps.faceFit:
            return faceReady(draft)
        case steps.setup:
            return setupReady(draft)
        case steps.review:
            return true
    }
}

/** The furthest step reachable: every step before it is complete. */
export function furthestStep(draft: MeasureDraft): StepIndex {
    return allSteps.find((step) => step !== lastStep && !stepReady(draft, step)) ?? lastStep
}

/**
 * A saved measure's values in the form its tool's issue takes, so the issue reads them back as
 * the tool gave them: a VR Headset Picker or WIMFOV link as the link, WIMFOV points as points.
 */
export function savedIssueMeasure(saved: KeptSubmission): IssueMeasure {
    const { tool, measures, ceiling, cornerMask, background, provenance } = saved

    if (tool === 'atlas') return { kind: 'atlas', measure: { measures, ceiling, cornerMask, background } }

    if (provenance.input === 'link' && provenance.linkData !== null) {
        return tool === 'vrhp' ? { kind: 'vrhp', results: provenance.linkData } : { kind: 'wimfov-link', resultId: provenance.linkData }
    }

    if (tool === 'wimfov' && provenance.input === 'paste') return { kind: 'wimfov-points', measures }

    if (tool === 'testhmd') return { kind: 'testhmd', ...testHmdTotals(measures) }
    return { kind: 'typed', measures }
}

const issueMeasureOf = (values: Values): IssueMeasure => (values.kind === 'saved' ? savedIssueMeasure(values.submission) : values)

type FieldsResult =
    | { readonly ok: true; readonly fields: IssueFields; readonly values: Values }
    | { readonly ok: false; readonly error: 'incomplete' }

function fieldsOf(draft: MeasureDraft): FieldsResult {
    const result = valuesOf(draft)

    if (furthestStep(draft) !== lastStep || !result.ok || draft.tool === null) return { ok: false, error: 'incomplete' }
    const fields: IssueFields = {
        tool: draft.tool,
        headset: draft.headset,
        'headset-name': draft.headset === otherHeadset ? draft.otherHeadsetName.trim() : '',
        ...measureFieldsOf(issueMeasureOf(result.values)),
        'eye-depth': draft.eyeDepth ?? '',
        'nose-bridge': draft.noseBridge ?? '',
        modded: draft.physicallyModded ? 'yes' : 'no',
        tuned: draft.driverTuned ? 'yes' : 'no',
        'tuning-details': draft.tuningDetails.trim(),
        gaze: draft.gaze ?? '',
        ipd: draft.ipd.trim(),
        'facial-interface': draft.facialInterface.trim(),
        note: draft.note.trim(),
    }

    return { ok: true, fields, values: result.values }
}

export type IssueResult =
    | { readonly ok: true; readonly url: string; readonly fields: IssueFields }
    | { readonly ok: false; readonly error: 'incomplete' | 'url-too-long' | IssueError }

/** Why the form can't open a GitHub issue yet. */
export type IssueProblem = Extract<IssueResult, { readonly ok: false }>['error']

/** The prefilled GitHub issue, once every step is complete and the whole form passes the checks. */
export const issueOf = (draft: MeasureDraft): IssueResult => draftOutcome(draft).issue

export type KeptMeasureResult =
    | { readonly ok: true; readonly submission: Submission }
    | { readonly ok: false; readonly error: 'incomplete' | 'wimfov-link' | IssueError }

/**
 * The measure as it would be published, to keep or compare with without publishing. A WIMFOV
 * read-only link holds no values the browser can read, so it can't be kept; its points can.
 */
export function keptMeasureOf(draft: MeasureDraft): KeptMeasureResult {
    const result = fieldsOf(draft)

    return result.ok ? keptOfFields(result.fields) : result
}

function keptOfFields(fields: IssueFields): KeptMeasureResult {
    return fields['wimfov-link'] === '' ? submissionFromFields(fields) : { ok: false, error: 'wimfov-link' }
}

function issueOfFields(fields: IssueFields): IssueResult {
    const url = issueUrlOfFields(fields)

    return url.ok ? { ok: true, url: url.url, fields } : url
}

export interface DraftOutcome {
    readonly issue: IssueResult
    readonly kept: KeptMeasureResult
}

/**
 * The issue and the kept measure from one reading of the draft's fields. The Action reads a
 * WIMFOV read-only link's values, so its issue opens with the checks it can't run here left to it.
 */
export function draftOutcome(draft: MeasureDraft): DraftOutcome {
    const result = fieldsOf(draft)

    if (!result.ok) return { issue: result, kept: result }
    const { fields } = result

    if (fields['wimfov-link'] !== '') return { issue: issueOfFields(fields), kept: keptOfFields(fields) }
    const kept = submissionFromFields(fields)

    return { issue: kept.ok ? issueOfFields(fields) : kept, kept }
}

/**
 * A FOV Atlas measure just taken, to keep without publishing before every step is answered. It
 * stores only what is answered: the headset and face fit once given, the setup answers (gaze,
 * tuning, IPD, cushion, note) once the Setup step is complete, and nothing in their place before.
 * With every step answered it is the measure as it would be published.
 */
export function keptFinishedMeasure(draft: MeasureDraft): KeptSubmission | null {
    const measure = draft.atlasMeasure

    if (draft.tool !== 'atlas' || measure === null) return null
    const complete = keptMeasureOf(draft)

    if (complete.ok) return complete.submission
    const headsetGiven = headsetReady(draft)
    const kept: KeptSubmission = {
        tool: 'atlas',
        headset: headsetGiven ? draft.headset : '',
        otherHeadsetName: headsetGiven && draft.headset === otherHeadset ? draft.otherHeadsetName.trim() : '',
        measures: measure.measures,
        ceiling: measure.ceiling,
        cornerMask: measure.cornerMask,
        background: measure.background,
        provenance: { input: 'measured', linkData: null },
        reportedHeadset: '',
        face: draft.eyeDepth === null || draft.noseBridge === null ? null : { eyeDepth: draft.eyeDepth, noseBridge: draft.noseBridge },
        tuning: null,
        gaze: null,
        ipd: null,
        facialInterface: '',
        note: '',
    }

    return keptSubmissionProblem(kept) === null ? kept : null
}
