/**
 * The comments the submission workflow posts on an issue. They are the Action's output on
 * GitHub, written in English here with their own labels. Nothing from the issue is echoed except
 * the validated headset id and numbers worked out from validated values.
 */

import { formatDegrees } from './degrees.ts'
import { issueFields, withdrawCommand, type IssueError } from './issueForm.ts'
import type { PlainTextProblem } from './plainText.ts'
import { differsFromAverageDegrees, type RenderedDifference, type RenderedValueName } from './renderedAverage.ts'
import { ipdRange, toolNameOf, type Submission, type TextField } from './submission.ts'

const textFields: ReadonlySet<string> = new Set<TextField>(['headset-name', 'tuning-details', 'facial-interface', 'note'])

const textProblemSentences: readonly (readonly [PlainTextProblem, string])[] = [
    ['too-long', 'is too long'],
    ['control-character', 'contains control or text-direction characters'],
    ['markup', 'contains `<` or `>`: use plain text only'],
    ['heading-line', 'has a line starting with `#`'],
]

type FixedError = Exclude<IssueError, `${TextField}-${PlainTextProblem}`>

const errorMessages: Readonly<Record<FixedError, string>> = {
    'body-too-long': 'The issue body is far longer than any submission.',
    'body-malformed': 'The issue body does not match the submission form: every section of the form must be there, once, with its heading unchanged.',
    'tool-invalid': '“Measuring tool” must be one of `atlas`, `vrhp`, `wimfov` or `testhmd`.',
    'headset-invalid': '“Headset model” must be the id of a model in the FOV Atlas catalogue, such as `bigscreen-beyond-2`, or `other`.',
    'headset-name-missing': "“Headset model” is `other`, so “Headset name, if not listed” must give the model's name.",
    'headset-name-unexpected': '“Headset name, if not listed” must be empty when “Headset model” is a catalogue id.',
    'measure-missing': '“Measure” is empty.',
    'measure-invalid': '“Measure” is not in the format this tool expects.',
    'wimfov-link-wrong-tool': 'A WIMFOV link was given, but the measuring tool is not `wimfov`.',
    'wimfov-page-unavailable': 'The WIMFOV result page could not be read. Check the link, or paste the `points` value instead.',
    'wimfov-mismatch': 'The pasted WIMFOV points differ from the result behind the WIMFOV link. Keep only one of the two.',
    'wimfov-points-invalid': 'The WIMFOV points must be written as `left|right`, with 16 comma-separated values for each eye.',
    'wimfov-angle-out-of-range': 'A WIMFOV value is above 180°.',
    'wimfov-link-not-read-only':
    'Only the WIMFOV read-only link (`https://andreasaronsson.com/!apps/wimfov/?id=…`) is accepted. Never post your WIMFOV edit link in public: anyone with it can change or delete your result. If you posted it here, remove it from the issue.',
    'wimfov-page-too-large': 'The WIMFOV link did not lead to a WIMFOV result page.',
    'wimfov-page-unrecognised': 'The WIMFOV link did not lead to a WIMFOV result page.',
    'wimfov-page-id-mismatch': 'The WIMFOV result page is for a different result than the link.',
    'eye-depth-invalid': '“Eyes vs brow” must be `deep-set`, `in-between` or `almost-flush`.',
    'nose-bridge-invalid': '“Nose bridge” must be `low`, `in-between` or `high`.',
    'modded-invalid': '“Physically modded” must be `yes` or `no`.',
    'tuned-invalid': '“Driver tuned” must be `yes` or `no`.',
    'gaze-invalid': '“Gaze while measuring” must be `fixed` or `free`.',
    'ipd-invalid': '“Lens IPD (mm)” must be a number of millimetres such as `63` or `63.5`.',
    'testhmd-out-of-range': 'The TestHMD figures must be above 0° and at most 360°, with at most one decimal place.',
    'vrhp-too-long': 'The VR Headset Picker link is too long.',
    'vrhp-no-results-parameter': 'The VR Headset Picker link has no results in it. Copy the share link from your results page.',
    'vrhp-not-base64url': 'The VR Headset Picker link is damaged. Copy the share link again.',
    'vrhp-too-short': 'The VR Headset Picker link is cut short. Copy the share link again.',
    'vrhp-trailing-data': 'The VR Headset Picker link has unexpected data at its end. Copy the share link again.',
    'vrhp-unsupported-version': 'This VR Headset Picker link comes from a version that is not supported yet.',
    'vrhp-angle-out-of-range': 'An angle in the VR Headset Picker link is negative, or 90° or more, which its format cannot hold.',
    'vrhp-total-out-of-range': 'A rendered total in the VR Headset Picker link is above 360°.',
    'vrhp-headset-name-invalid': 'The headset name inside the VR Headset Picker link is not plain text.',
    'vrhp-headset-id-invalid': 'The headset id inside the VR Headset Picker link is malformed.',
    'unknown-tool': '“Measuring tool” is not a known tool.',
    'missing-direction': 'A required direction is missing from the measure.',
    'unexpected-direction': 'The measure has a direction this tool does not measure.',
    'angle-out-of-range': 'An angle is negative, above 180°, or has more than two decimal places.',
    'testhmd-not-symmetric': 'The TestHMD values must split evenly over both sides.',
    'ceiling-not-allowed': "Measures from this tool can't include a rendered field of view of that kind.",
    'ceiling-out-of-range': 'The rendered field of view is out of range.',
    'corner-mask-not-allowed': 'The corner-mask state does not fit this measure.',
    'background-not-allowed': 'The background does not fit this measure.',
    'input-not-allowed': "Measures from this tool can't be entered that way.",
    'reported-headset-invalid': 'The headset name reported by the tool is not plain text or is too long.',
    'ipd-out-of-range': `“Lens IPD (mm)” must be between ${String(ipdRange.minimum)} and ${String(ipdRange.maximum)} mm.`,
}

const messages = new Map<string, string>([
    ...Object.entries(errorMessages),
    ...issueFields
        .filter(({ id }) => textFields.has(id))
        .flatMap(({ id, label }) =>
            textProblemSentences.map(([problem, sentence]): [string, string] => [`${id}-${problem}`, `“${label}” ${sentence}.`]),),
])

export function messageFor(error: IssueError): string {
    return messages.get(error) ?? 'The submission is invalid.'
}

const commentValueLabels: Readonly<Record<RenderedValueName, string>> = {
    leftWidth: 'width, left eye',
    leftHeight: 'height, left eye',
    rightWidth: 'width, right eye',
    rightHeight: 'height, right eye',
    horizontal: 'horizontal, both eyes',
    overlap: 'overlap, both eyes',
    leftEyeLeft: 'left eye, left edge',
    leftEyeRight: 'left eye, right edge',
    leftEyeUp: 'left eye, top edge',
    leftEyeDown: 'left eye, bottom edge',
    rightEyeLeft: 'right eye, left edge',
    rightEyeRight: 'right eye, right edge',
    rightEyeUp: 'right eye, top edge',
    rightEyeDown: 'right eye, bottom edge',
    turn: "outward angle of each eye's picture",
}
const commentValueLabelsByName: ReadonlyMap<string, string> = new Map(Object.entries(commentValueLabels))

/** Each value's words in the maintainers' note. */
export function commentValueLabel(name: RenderedValueName): string {
    const label = commentValueLabelsByName.get(name)

    if (label === undefined) throw new Error(`No comment label for ${name}`)
    return label
}

function differenceSentence({ name, value, mean, count }: RenderedDifference): string {
    const others = count === 1 ? 'the 1 other measure' : `the ${String(count)} other measures`

    return `${commentValueLabel(name)}: ${formatDegrees(value)}, against ${formatDegrees(mean)} on average over ${others}` +
        ` (${formatDegrees(Math.abs(value - mean))} apart)`
}

const differencesNote = (differences: readonly RenderedDifference[]): string =>
    differences.length === 0
        ? ''
        : ` Note for the maintainers: this headset's rendered field of view differs by more than ${String(differsFromAverageDegrees)}°` +
            " from the average of this model's other measures." +
            ` It may be a different version of the model, or a mistake: ${differences.map(differenceSentence).join('; ')}.` +
            ' The measure is published anyway; once its model has three or more such measures, a headset this far off is left out of the average.'

/** Appended when the issue has a version accepted earlier, which a comment on a failed edit must not hide. */
const keptNote = (keepsAccepted: boolean): string =>
    keepsAccepted ? ' The version accepted earlier stays published until a valid edit replaces it.' : ''

export const withdrawnComment = 'Your measure has been removed from FOV Atlas. It disappears from the site at the next update.'

export const notFoundComment = 'There is no stored measure for this issue.'

export function invalidComment(error: IssueError, keepsAccepted: boolean): string {
    return `This measure couldn't be accepted: ${messageFor(error)} Edit the issue to fix it; it's checked again after every edit.${keptNote(keepsAccepted)}`
}

export function newHeadsetComment(keepsAccepted: boolean): string {
    return "Thanks! Everything else is valid, but this headset isn't in the FOV Atlas list yet." +
        " A maintainer will check the model and add it to the list. Until then, this issue stays open and the measure isn't published." +
        keptNote(keepsAccepted)
}

/** The thanks for a stored measure, with a note for the maintainers when its rendered field of view differs from the model's average. */
export function acceptedComment(submission: Submission, differences: readonly RenderedDifference[]): string {
    return `Thanks! Your ${toolNameOf(submission.tool)} measure of \`${submission.headset}\` is accepted and appears on the site at the next update.` +
        ` Comment \`${withdrawCommand}\` here at any time to remove it.${differencesNote(differences)}`
}
