import { describe, expect, it } from 'vitest'
import { readIssueForm, renderIssueBody, submissionFromFields } from '../../src/lib/issueForm'
import {
    allSteps,
    draftOnLeaving,
    draftOutcome,
    emptyDraft,
    finishSteps,
    furthestStep,
    headsetChoiceOfVrhpLink,
    keptMeasureOf,
    lastStep,
    savedDraft,
    setupProblems,
    stepReady,
    steps,
    isShownValuesProblem,
    valuesOf,
    vrhpPrefill,
    headsetNameProblem,
    withBrand,
    type MeasureDraft,
    type SetupProblem,
    type ValuesProblem,
} from '../../src/lib/measureDraft'
import { decodeVrhpLink, type VrhpMeasure } from '../../src/lib/vrhpLink'
import { wimfovResultLink } from '../../src/lib/wimfov'
import { atlasSubmission, encodeVrhpPayload, testHmdSubmission, vrhpShareLink, wimfovPage, wimfovPoints, wimfovResultId } from './fixtures'

const draftWith = (changes: Partial<MeasureDraft>): MeasureDraft => ({ ...emptyDraft(), ...changes })

/** Every step filled in, for the given values. */
const completeDraft = (changes: Partial<MeasureDraft>): MeasureDraft =>
    draftWith({
        brand: 'Bigscreen',
        headset: 'bigscreen-beyond-2',
        eyeDepth: 'deep-set',
        noseBridge: 'high',
        gaze: 'fixed',
        ...changes,
    })

describe('valuesOf', () => {
    it('needs a tool first', () => {
        expect(valuesOf(emptyDraft())).toEqual({ ok: false, problem: 'no-tool' })
    })

    it('decodes a VR Headset Picker link, keeping its results value', () => {
        const result = valuesOf(draftWith({ tool: 'vrhp', vrhpLink: ` ${vrhpShareLink()} ` }))

        expect(result.ok && result.values.kind === 'vrhp' && result.values.results).toBe(encodeVrhpPayload())
    })

    it.each<[string, Partial<MeasureDraft>, ValuesProblem]>([
        ['an empty VR Headset Picker link', { tool: 'vrhp', vrhpLink: '  ' }, 'empty'],
        ['a damaged VR Headset Picker link', { tool: 'vrhp', vrhpLink: 'https://vrheadsetpicker.com/?results=AAAA' }, 'vrhp-too-short'],
        ['an empty WIMFOV link', { tool: 'wimfov', wimfovLink: '' }, 'empty'],
        ['a WIMFOV edit link', { tool: 'wimfov', wimfovLink: 'https://andreasaronsson.com/!apps/wimfov/?id=b09b0749&edit=1f2e' }, 'wimfov-edit-link'],
        ['another site’s link', { tool: 'wimfov', wimfovLink: 'https://example.com/?id=b09b0749' }, 'wimfov-not-a-link'],
        ['text that is no link', { tool: 'wimfov', wimfovLink: 'b09b0749' }, 'wimfov-not-a-link'],
        ['empty WIMFOV points', { tool: 'wimfov', wimfovInput: 'points', wimfovPoints: '' }, 'empty'],
        ['malformed WIMFOV points', { tool: 'wimfov', wimfovInput: 'points', wimfovPoints: '1,2,3|4,5' }, 'wimfov-points-invalid'],
        ['a missing TestHMD angle', { tool: 'testhmd', testHmdHorizontal: '100', testHmdVertical: '' }, 'empty'],
        ['a TestHMD angle that is not a number', { tool: 'testhmd', testHmdHorizontal: '100°', testHmdVertical: '90' }, 'testhmd-not-a-number'],
        ['a TestHMD angle with two decimals', { tool: 'testhmd', testHmdHorizontal: '100.25', testHmdVertical: '90' }, 'testhmd-not-a-number'],
        ['a TestHMD angle past a full turn', { tool: 'testhmd', testHmdHorizontal: '400', testHmdVertical: '90' }, 'testhmd-out-of-range'],
        ['a zero TestHMD angle', { tool: 'testhmd', testHmdHorizontal: '0', testHmdVertical: '90' }, 'testhmd-out-of-range'],
    ])('refuses %s', (_description, changes, problem) => {
        expect(valuesOf(draftWith(changes))).toEqual({ ok: false, problem })
    })

    it('accepts a WIMFOV read-only link and pasted points', () => {
        const link = valuesOf(draftWith({ tool: 'wimfov', wimfovLink: wimfovResultLink(wimfovResultId) }))

        expect(link).toEqual({ ok: true, values: { kind: 'wimfov-link', resultId: wimfovResultId } })
        const points = valuesOf(draftWith({ tool: 'wimfov', wimfovInput: 'points', wimfovPoints: `"points":"${wimfovPoints}"` }))

        expect(points.ok && points.values.kind).toBe('wimfov-points')
    })

    it('splits TestHMD angles into halves', () => {
        const result = valuesOf(draftWith({ tool: 'testhmd', testHmdHorizontal: ' 102.5 ', testHmdVertical: '96' }))

        expect(result.ok && result.values.kind === 'testhmd' && result.values.measures.left).toEqual({ left: 51.25, up: 48, down: 48 })
    })
})

describe('isShownValuesProblem', () => {
    it('stays quiet while a field is not filled in', () => {
        expect(isShownValuesProblem('empty')).toBe(false)
        expect(isShownValuesProblem('no-tool')).toBe(false)
    })

    it.each<ValuesProblem>(['wimfov-edit-link', 'vrhp-too-short', 'wimfov-points-invalid', 'testhmd-out-of-range'])('shows %s', (problem) => {
        expect(isShownValuesProblem(problem)).toBe(true)
    })
})

describe('vrhpPrefill', () => {
    it('preselects the catalog headset of a new link', () => {
        const draft = draftWith({ tool: 'vrhp', vrhpLink: vrhpShareLink() })

        expect(vrhpPrefill(draft)).toEqual({
            prefilledFrom: encodeVrhpPayload(),
            brand: 'Bigscreen',
            headset: 'bigscreen-beyond-2',
            otherHeadsetName: '',
        })
    })

    it('preselects "other" with the link’s name for a model the catalog lacks', () => {
        const draft = draftWith({ tool: 'vrhp', vrhpLink: vrhpShareLink({ name: 'Boba 3', id: null }) })

        expect(vrhpPrefill(draft)).toMatchObject({ brand: 'other', headset: 'other', otherHeadsetName: 'Boba 3' })
    })

    it('only remembers a link that names no usable headset', () => {
        const draft = draftWith({ tool: 'vrhp', vrhpLink: vrhpShareLink({ name: null, id: null }) })

        expect(vrhpPrefill(draft)).toEqual({ prefilledFrom: encodeVrhpPayload({ name: null, id: null }) })
    })

    it('keeps a choice made after the same link', () => {
        const draft = draftWith({ tool: 'vrhp', vrhpLink: vrhpShareLink(), prefilledFrom: encodeVrhpPayload(), headset: 'htc-vive' })

        expect(vrhpPrefill(draft)).toBeNull()
    })

    it('does nothing for other tools or unreadable links', () => {
        expect(vrhpPrefill(draftWith({ tool: 'testhmd', testHmdHorizontal: '100', testHmdVertical: '90' }))).toBeNull()
        expect(vrhpPrefill(draftWith({ tool: 'vrhp', vrhpLink: 'nothing' }))).toBeNull()
    })
})

describe('draftOnLeaving', () => {
    const draft = draftWith({ tool: 'vrhp', vrhpLink: vrhpShareLink() })

    it('preselects the link’s headset going on from the values step', () => {
        expect(draftOnLeaving(draft, steps.values, steps.headset)).toEqual(vrhpPrefill(draft))
        expect(draftOnLeaving(draft, steps.values, steps.review)).toMatchObject({ headset: 'bigscreen-beyond-2' })
    })

    it('changes nothing on going back from the values step or leaving any other step', () => {
        expect(draftOnLeaving(draft, steps.values, steps.tool)).toBeNull()
        expect(draftOnLeaving(draft, steps.tool, steps.values)).toBeNull()
        expect(draftOnLeaving(draft, steps.headset, steps.faceFit)).toBeNull()
    })
})

describe('steps', () => {
    it('lists every step in order, the finish steps from the headset on', () => {
        expect(allSteps).toEqual([0, 1, 2, 3, 4, 5])
        expect(finishSteps).toEqual([steps.headset, steps.faceFit, steps.setup, steps.review])
        expect(lastStep).toBe(steps.review)
    })
})

describe('headset step', () => {
    it('needs a catalog model, or "other" with a name', () => {
        expect(stepReady(draftWith({ headset: '' }), 2)).toBe(false)
        expect(stepReady(draftWith({ headset: 'htc-vive' }), 2)).toBe(true)
        expect(stepReady(draftWith({ headset: 'other', otherHeadsetName: '' }), 2)).toBe(false)
        expect(stepReady(draftWith({ headset: 'other', otherHeadsetName: 'Boba 3' }), 2)).toBe(true)
    })

    it('explains a name that cannot be sent, and only then', () => {
        expect(headsetNameProblem(draftWith({ headset: 'other', otherHeadsetName: '' }))).toBeNull()
        expect(headsetNameProblem(draftWith({ headset: 'other', otherHeadsetName: 'Boba 3' }))).toBeNull()
        expect(headsetNameProblem(draftWith({ headset: 'htc-vive', otherHeadsetName: '<b>' }))).toBeNull()
        expect(headsetNameProblem(draftWith({ headset: 'other', otherHeadsetName: '<b>' }))).toEqual({ kind: 'not-plain-text' })
        expect(headsetNameProblem(draftWith({ headset: 'other', otherHeadsetName: 'x'.repeat(81) }))).toEqual({ kind: 'too-long', maximumLength: 80 })
    })

    it('waits for a model of a brand with several', () => {
        expect(withBrand('Meta')).toEqual({ brand: 'Meta', headset: '', otherHeadsetName: '' })
    })

    it('picks the only model of a brand at once', () => {
        expect(withBrand('Apple').headset).toBe('apple-vision-pro')
    })

    it('takes a model the catalog lacks, its name typed afresh', () => {
        expect(withBrand('other')).toEqual({ brand: 'other', headset: 'other', otherHeadsetName: '' })
        expect(withBrand('HTC').otherHeadsetName).toBe('')
    })
})

describe('setup step', () => {
    it('needs the gaze and nothing else', () => {
        expect(stepReady(draftWith({}), 4)).toBe(false)
        expect(stepReady(draftWith({ gaze: 'free' }), 4)).toBe(true)
    })

    const ipdOutOfRange: SetupProblem = { kind: 'ipd-out-of-range', minimum: 45, maximum: 85 }

    it.each<[Partial<MeasureDraft>, string, SetupProblem]>([
        [{ tuningDetails: 'x'.repeat(201) }, 'tuningDetails', { kind: 'too-long', maximumLength: 200 }],
        [{ facialInterface: 'a <b>' }, 'facialInterface', { kind: 'not-plain-text' }],
        [{ note: 'fine\n# heading' }, 'note', { kind: 'heading-line' }],
        [{ ipd: '30' }, 'ipd', ipdOutOfRange],
        [{ ipd: '63.25' }, 'ipd', ipdOutOfRange],
        [{ ipd: 'wide' }, 'ipd', ipdOutOfRange],
    ])('refuses %j', (changes, field, problem) => {
        const problems = setupProblems(draftWith({ gaze: 'fixed', ...changes }))

        expect(problems).toEqual({ [field]: problem })
        expect(stepReady(draftWith({ gaze: 'fixed', ...changes }), 4)).toBe(false)
    })

    it('accepts a multi-line note and an IPD with one decimal', () => {
        expect(setupProblems(draftWith({ note: 'one\ntwo', ipd: ' 63.5 ' }))).toEqual({})
    })
})

describe('furthestStep', () => {
    it('stops at the first incomplete step', () => {
        expect(furthestStep(emptyDraft())).toBe(0)
        expect(furthestStep(draftWith({ tool: 'vrhp' }))).toBe(1)
        expect(furthestStep(draftWith({ tool: 'vrhp', vrhpLink: vrhpShareLink() }))).toBe(2)
        expect(furthestStep(completeDraft({ tool: 'vrhp', vrhpLink: vrhpShareLink(), noseBridge: null }))).toBe(3)
        expect(furthestStep(completeDraft({ tool: 'vrhp', vrhpLink: vrhpShareLink(), gaze: null }))).toBe(4)
        expect(furthestStep(completeDraft({ tool: 'vrhp', vrhpLink: vrhpShareLink() }))).toBe(lastStep)
        expect(stepReady(emptyDraft(), lastStep)).toBe(true)
    })
})

describe('the issue of draftOutcome', () => {
    const fieldsOfUrl = (url: string): ReadonlyMap<string, string> => new Map(new URL(url).searchParams)

    it('refuses an incomplete form', () => {
        expect(draftOutcome(draftWith({ tool: 'vrhp', vrhpLink: vrhpShareLink() })).issue).toEqual({ ok: false, error: 'incomplete' })
    })

    it('opens an issue the Action accepts for a VR Headset Picker link', () => {
        const draft = completeDraft({
            tool: 'vrhp',
            vrhpLink: vrhpShareLink(),
            physicallyModded: true,
            tuningDetails: ' Large FOV ',
            ipd: '63.5',
            facialInterface: 'stock',
            note: 'first line\nsecond line',
        })
        const issue = draftOutcome(draft).issue

        if (!issue.ok) throw new Error(issue.error)
        const parameters = fieldsOfUrl(issue.url)

        expect(parameters.get('measure')).toBe(vrhpShareLink())
        expect(parameters.get('modded')).toBe('yes')
        expect(parameters.get('tuned')).toBe('no')
        expect(parameters.get('tuning-details')).toBe('Large FOV')
        const body = readIssueForm(renderIssueBody(issue.fields))

        expect(body.ok && submissionFromFields(body.fields).ok).toBe(true)
    })

    it('opens an issue for a WIMFOV read-only link that the Action reads', () => {
        const issue = draftOutcome(completeDraft({ tool: 'wimfov', wimfovLink: wimfovResultLink(wimfovResultId) })).issue

        if (!issue.ok) throw new Error(issue.error)
        expect(issue.fields.measure).toBe('')
        expect(fieldsOfUrl(issue.url).get('wimfov-link')).toBe(wimfovResultLink(wimfovResultId))
        expect(submissionFromFields(issue.fields, { wimfovPage: wimfovPage() }).ok).toBe(true)
    })

    it('sends pasted WIMFOV points in WIMFOV’s own layout', () => {
        const issue = draftOutcome(completeDraft({ tool: 'wimfov', wimfovInput: 'points', wimfovPoints: wimfovPoints })).issue

        expect(issue.ok && issue.fields.measure).toBe(wimfovPoints)
    })

    it('sends TestHMD angles as typed, with a headset the catalog lacks', () => {
        const issue = draftOutcome(
            completeDraft({
                tool: 'testhmd',
                testHmdHorizontal: '102.5',
                testHmdVertical: '96',
                brand: 'other',
                headset: 'other',
                otherHeadsetName: ' Boba 3 ',
            }),
        ).issue

        if (!issue.ok) throw new Error(issue.error)
        expect(issue.fields.measure).toBe('{"horizontal":102.5,"vertical":96}')
        expect(issue.fields['headset-name']).toBe('Boba 3')
        expect(fieldsOfUrl(issue.url).get('title')).toBe('Measure: Boba 3 (testhmd)')
    })

    it('refuses a form too long for a GitHub link', () => {
        const wide = '€'.repeat(200)
        const issue = draftOutcome(
            completeDraft({ tool: 'wimfov', wimfovInput: 'points', wimfovPoints, tuningDetails: wide, facialInterface: wide, note: '€'.repeat(500) }),
        ).issue

        expect(issue).toEqual({ ok: false, error: 'url-too-long' })
    })
})

describe('keptMeasureOf', () => {
    it('keeps the measure exactly as it would be published', () => {
        const kept = keptMeasureOf(completeDraft({ tool: 'testhmd', testHmdHorizontal: '102.5', testHmdVertical: '96', ipd: '63' }))

        if (!kept.ok) throw new Error(kept.error)
        expect(kept.submission).toMatchObject({ tool: 'testhmd', headset: 'bigscreen-beyond-2', ipd: 63, gaze: 'fixed' })
    })

    it('refuses an incomplete form', () => {
        expect(keptMeasureOf(emptyDraft())).toEqual({ ok: false, error: 'incomplete' })
    })

    it('cannot keep a WIMFOV read-only link, whose values only the Action reads', () => {
        expect(keptMeasureOf(completeDraft({ tool: 'wimfov', wimfovLink: wimfovResultLink(wimfovResultId) }))).toEqual({
            ok: false,
            error: 'wimfov-link',
        })
    })
})

describe('draftOutcome', () => {
    it('gives the same kept measure as keptMeasureOf', () => {
        const drafts = [
            emptyDraft(),
            completeDraft({ tool: 'testhmd', testHmdHorizontal: '102.5', testHmdVertical: '96' }),
            completeDraft({ tool: 'wimfov', wimfovLink: wimfovResultLink(wimfovResultId) }),
        ]

        for (const draft of drafts) {
            expect(draftOutcome(draft).kept).toEqual(keptMeasureOf(draft))
        }
    })
})

describe('savedDraft', () => {
    it('reaches the review with every answer of a complete saved measure, which comes back unchanged', () => {
        const draft = savedDraft(atlasSubmission)

        expect(draft).toMatchObject({ tool: 'atlas', brand: 'Bigscreen', ipd: '63.5', driverTuned: true, tuningDetails: 'Pimax Play wide mode' })
        expect(valuesOf(draft)).toEqual({ ok: true, values: { kind: 'saved', submission: atlasSubmission } })
        expect(vrhpPrefill(draft)).toBeNull()
        expect(furthestStep(draft)).toBe(lastStep)
        expect(keptMeasureOf(draft)).toEqual({ ok: true, submission: atlasSubmission })
        expect(draftOutcome(draft).issue.ok).toBe(true)
    })

    it('stops at the first answer a saved measure leaves out', () => {
        const draft = savedDraft({ ...atlasSubmission, headset: '', face: null, tuning: null, gaze: null, ipd: null })

        expect(draft).toMatchObject({ brand: '', headset: '', eyeDepth: null, physicallyModded: false, tuningDetails: '', gaze: null, ipd: '' })
        expect(furthestStep(draft)).toBe(2)
        expect(savedDraft({ ...testHmdSubmission, headset: 'other', otherHeadsetName: 'Boba 3' }).brand).toBe('other')
    })

    it('sends each tool’s values in its own form', () => {
        const fieldsOf = (submission: Parameters<typeof savedDraft>[0]) => {
            const issue = draftOutcome(savedDraft(submission)).issue

            if (!issue.ok) throw new Error(issue.error)
            return issue.fields
        }
        const results = encodeVrhpPayload()

        expect(fieldsOf({ ...testHmdSubmission, tool: 'vrhp', provenance: { input: 'link', linkData: results } }).measure).toContain(results)
        expect(fieldsOf(testHmdSubmission).measure).toBe('{"horizontal":104.5,"vertical":95}')
        const wimfovLinked = fieldsOf({ ...testHmdSubmission, tool: 'wimfov', provenance: { input: 'link', linkData: wimfovResultId } })

        expect(wimfovLinked['wimfov-link']).toBe(wimfovResultLink(wimfovResultId))
        expect(keptMeasureOf(savedDraft({ ...testHmdSubmission, tool: 'wimfov', provenance: { input: 'link', linkData: wimfovResultId } }))).toEqual({
            ok: false,
            error: 'wimfov-link',
        })
    })
})

describe('headsetChoiceOfVrhpLink', () => {
    const measureOf = (payload: string): VrhpMeasure => {
        const result = decodeVrhpLink(payload)

        if (!result.ok) throw new Error(result.error)
        return result.measure
    }

    it.each([
        ['the catalog model the link was made for', {}, { headset: 'bigscreen-beyond-2', otherHeadsetName: '' }],
        ['other with the link’s name for an unknown id', { name: 'Boba 3', id: 'meta-boba-3' }, { headset: 'other', otherHeadsetName: 'Boba 3' }],
        ['other with the link’s name for a typed-in headset', { name: 'Boba 3', id: null }, { headset: 'other', otherHeadsetName: 'Boba 3' }],
        ['nothing without a name or a known id', { name: null, id: null }, null],
        ['nothing when the name is too long for the form', { name: 'x'.repeat(81), id: null }, null],
    ])('picks %s', (_description, parts, expected) => {
        expect(headsetChoiceOfVrhpLink(measureOf(encodeVrhpPayload(parts)))).toEqual(expected)
    })
})
