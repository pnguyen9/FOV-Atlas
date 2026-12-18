/**
 * The submission issue: the prefilled link the site opens, and the parser that reads the issue
 * body back into a validated submission.
 *
 * GitHub renders an issue form as one `### <label>` section per field, with `_No response_` for
 * an empty one. Only text inputs and textareas can be prefilled from the link, so every field is
 * one, holding the canonical value. The fields and labels here must match
 * `.github/ISSUE_TEMPLATE/submission.yml`.
 *
 * The tool's raw data travels as the tool gave it (a VR Headset Picker share link, WIMFOV's
 * points or read-only link, TestHMD's two figures) and is decoded again (`issueMeasure.ts`), so an
 * edited issue goes through the same checks as a fresh one.
 */

import { isBase64Url } from './base64url.ts'
import { otherHeadset } from './headsets.ts'
import { decodeMeasure, type MeasureError } from './issueMeasure.ts'
import { oneOf } from './json.ts'
import {
    eyeDepths,
    gazes,
    headsetProblem,
    ipdProblem,
    noseBridges,
    submissionProblem,
    tools,
    type Submission,
    type SubmissionError,
} from './submission.ts'
import { vrhpResultsLink } from './vrhpLink.ts'
import { parseWimfovLink } from './wimfov.ts'

export const issueFields = [
    { id: 'tool', label: 'Measuring tool' },
    { id: 'headset', label: 'Headset model' },
    { id: 'headset-name', label: 'Headset name, if not listed' },
    { id: 'measure', label: 'Measure' },
    { id: 'wimfov-link', label: 'WIMFOV read-only link' },
    { id: 'eye-depth', label: 'Eyes vs brow' },
    { id: 'nose-bridge', label: 'Nose bridge' },
    { id: 'modded', label: 'Physically modded' },
    { id: 'tuned', label: 'Driver tuned' },
    { id: 'tuning-details', label: 'Tuning details' },
    { id: 'gaze', label: 'Gaze while measuring' },
    { id: 'ipd', label: 'Lens IPD (mm)' },
    { id: 'facial-interface', label: 'Facial interface and cushion' },
    { id: 'note', label: 'Note' },
] as const
export type FieldId = (typeof issueFields)[number]['id']
export type IssueFields = Readonly<Record<FieldId, string>>

const issueTemplate = 'submission.yml'

/** The GitHub repository the issues are sent to, as `owner/name`. */
export const repository = 'pnguyen9/FOV-Atlas'
const issuesUrl = `https://github.com/${repository}/issues`

export const newIssueUrl = `${issuesUrl}/new`

/** The GitHub page of an accepted submission's issue. */
export function issueUrl(issue: number): string {
    return `${issuesUrl}/${String(issue)}`
}
/** The comment by which a sender removes their measure from the site. */
export const withdrawCommand = '/withdraw'
/** Browsers and GitHub start refusing links somewhere above 8 000 characters. */
const maximumUrlLength = 8000

/** Far above any valid body; caps the work done on hostile input. */
export const maximumBodyLength = 20_000
const emptyResponse = '_No response_'

export type IssueError =
    | 'body-too-long'
    | 'body-malformed'
    | 'tool-invalid'
    | 'eye-depth-invalid'
    | 'nose-bridge-invalid'
    | 'modded-invalid'
    | 'tuned-invalid'
    | 'gaze-invalid'
    | 'ipd-invalid'
    | MeasureError
    | SubmissionError

export type IssueParseResult =
    | { readonly ok: true; readonly submission: Submission }
    | { readonly ok: false; readonly error: IssueError }

export type IssueFormResult =
    | { readonly ok: true; readonly fields: IssueFields }
    | { readonly ok: false; readonly error: 'body-too-long' | 'body-malformed' }

export interface ParseOptions {
    /** The fetched WIMFOV result page, when the issue gives a WIMFOV read-only link. */
    readonly wimfovPage?: string | undefined
}

const headingPattern = /^### (.*)$/
const fieldIdByLabel = new Map<string, FieldId>(issueFields.map(({ id, label }) => [label, id]))

/** Splits a rendered issue form into its fields; every field must appear exactly once. */
export function readIssueForm(markdown: string): IssueFormResult {
    if (markdown.length > maximumBodyLength) return { ok: false, error: 'body-too-long' }
    const malformed = { ok: false, error: 'body-malformed' } as const
    const values = new Map<FieldId, string[]>()
    let current: string[] | null = null

    for (const line of markdown.replaceAll('\r\n', '\n').split('\n')) {
        const label = headingPattern.exec(line)?.[1]

        if (label === undefined) {
            if (current !== null) current.push(line)
            else if (line.trim() !== '') return malformed
            continue
        }
        const id = fieldIdByLabel.get(label.trim())

        if (id === undefined || values.has(id)) return malformed
        current = []
        values.set(id, current)
    }

    if (values.size !== issueFields.length) return malformed
    const fields = Object.fromEntries(
        [...values].map(([id, lines]) => {
            const value = lines.join('\n').trim()

            return [id, value === emptyResponse ? '' : value]
        }),
    ) as Record<FieldId, string>

    return { ok: true, fields }
}

/** The issue body as GitHub renders the form, for previews and tests. */
export function renderIssueBody(fields: IssueFields): string {
    const values = new Map(Object.entries(fields))

    return issueFields.map(({ id, label }) => `### ${label}\n\n${values.get(id) || emptyResponse}\n`).join('\n')
}

function choiceOf<Choice extends string>(value: string, choices: readonly Choice[]): Choice | null {
    return oneOf(choices)(value) ? value : null
}

const yesNo = ['yes', 'no'] as const

export function submissionFromFields(fields: IssueFields, options: ParseOptions = {}): IssueParseResult {
    const reject = (error: IssueError): IssueParseResult => ({ ok: false, error })
    const tool = choiceOf(fields.tool, tools)

    if (tool === null) return reject('tool-invalid')
    const headsetError = headsetProblem(fields.headset, fields['headset-name'])

    if (headsetError !== null) return reject(headsetError)
    const eyeDepth = choiceOf(fields['eye-depth'], eyeDepths)

    if (eyeDepth === null) return reject('eye-depth-invalid')
    const noseBridge = choiceOf(fields['nose-bridge'], noseBridges)

    if (noseBridge === null) return reject('nose-bridge-invalid')
    const modded = choiceOf(fields.modded, yesNo)

    if (modded === null) return reject('modded-invalid')
    const tuned = choiceOf(fields.tuned, yesNo)

    if (tuned === null) return reject('tuned-invalid')
    const gaze = choiceOf(fields.gaze, gazes)

    if (gaze === null) return reject('gaze-invalid')

    // A number out of range is left to the submission rules, which report it once the measure is read.
    if (ipdProblem(fields.ipd) === 'ipd-invalid') return reject('ipd-invalid')

    const measure = decodeMeasure(tool, fields, options.wimfovPage)

    if (!measure.ok) return measure
    const submission: Submission = {
        tool,
        headset: fields.headset,
        otherHeadsetName: fields['headset-name'],
        ...measure.decoded,
        face: { eyeDepth, noseBridge },
        tuning: { physicallyModded: modded === 'yes', driverTuned: tuned === 'yes', details: fields['tuning-details'] },
        gaze,
        ipd: fields.ipd === '' ? null : Number(fields.ipd),
        facialInterface: fields['facial-interface'],
        note: fields.note,
    }
    const problem = submissionProblem(submission)

    return problem === null ? { ok: true, submission } : reject(problem)
}

export function parseIssueBody(markdown: string, options: ParseOptions = {}): IssueParseResult {
    const form = readIssueForm(markdown)

    return form.ok ? submissionFromFields(form.fields, options) : form
}

/**
 * The body of a VR Headset Picker issue whose Measure field holds a bare `results` value, with
 * that value replaced by its full share link and the rest of the body as it was. Null for any
 * other body, and for a rewrite that would not read back as the very same submission.
 */
export function vrhpBodyWithFullLink(markdown: string): string | null {
    const form = readIssueForm(markdown)
    const results = form.ok ? form.fields.measure : ''
    const link = form.ok && form.fields.tool === 'vrhp' && isBase64Url(results) ? vrhpResultsLink(results) : null

    if (link === null) return null
    const lines = markdown.split('\n')
    const measureLabel = issueFields.find(({ id }) => id === 'measure')?.label
    const heading = lines.findIndex((line) => headingPattern.exec(line)?.[1]?.trim() === measureLabel)
    const valueLine = lines.findIndex((line, lineIndex) => lineIndex > heading && line.trim() === results)
    const rewritten = lines.map((line, lineIndex) => (lineIndex === valueLine ? line.replace(results, link) : line)).join('\n')
    const before = parseIssueBody(markdown)
    const after = parseIssueBody(rewritten)

    return before.ok && after.ok && JSON.stringify(before.submission) === JSON.stringify(after.submission) ? rewritten : null
}

/** The WIMFOV result the Action has to fetch before parsing, if the issue gives a link. */
export function wimfovResultToFetch(markdown: string): string | null {
    const form = readIssueForm(markdown)

    if (!form.ok || form.fields.tool !== 'wimfov' || form.fields['wimfov-link'] === '') return null
    const link = parseWimfovLink(form.fields['wimfov-link'])

    return link.ok ? link.resultId : null
}

export type IssueUrlResult =
    | { readonly ok: true; readonly url: string }
    | { readonly ok: false; readonly error: 'url-too-long' }

/**
 * The prefilled "new issue" link for fields that were already checked. A WIMFOV read-only link
 * can only be checked by the Action, which fetches the result page, so the site builds the link
 * from fields in that case.
 */
export function issueUrlOfFields(fields: IssueFields): IssueUrlResult {
    const headsetLabel = fields.headset === otherHeadset ? fields['headset-name'] : fields.headset
    const parameters: [string, string][] = [
        ['template', issueTemplate],
        ['title', `Measure: ${headsetLabel} (${fields.tool})`],
        ...Object.entries(fields).filter(([, value]) => value !== ''),
    ]
    const query = parameters.map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join('&')
    const url = `${newIssueUrl}?${query}`

    return url.length > maximumUrlLength ? { ok: false, error: 'url-too-long' } : { ok: true, url }
}
