import { describe, expect, it } from 'vitest'
import type { IssueError } from '../../src/lib/issueForm'
import {
    acceptedComment,
    commentValueLabel,
    invalidComment,
    messageFor,
    newHeadsetComment,
    notFoundComment,
    withdrawnComment,
} from '../../src/lib/actionComments'
import { renderedValueNames, type RenderedDifference, type RenderedValueName } from '../../src/lib/renderedAverage'
import { messages } from '../../src/i18n/generated/en'
import { wordsFor } from '../../src/i18n/messages'
import { atlasSubmission } from './fixtures'

describe('messageFor', () => {
    it.each([
        ['wimfov-link-not-read-only', 'Never post your WIMFOV edit link'],
        ['note-heading-line', '“Note” has a line starting with `#`.'],
        ['facial-interface-too-long', '“Facial interface and cushion” is too long.'],
        ['headset-name-markup', '“Headset name, if not listed” contains `<` or `>`'],
        ['headset-name-missing', 'must give the model’s name'],
        ['unknown', 'The submission is invalid.'],
    ])('explains %s', (error, expected) => {
        expect(messageFor(error as IssueError)).toContain(expected)
    })

    it('keeps every message on one line', () => {
        const errors: IssueError[] = ['body-malformed', 'vrhp-too-short', 'wimfov-mismatch', 'tuning-details-markup']

        for (const error of errors) expect(messageFor(error)).not.toMatch(/[\r\n]/)
    })
})

describe('commentValueLabel', () => {
    it.each(renderedValueNames)('words %s as the site does, in lower case', (name) => {
        expect(commentValueLabel(name)).toBe(wordsFor(messages.renderedAverage.valueLabels, name).toLowerCase())
    })

    it('throws on a name outside the rendered values', () => {
        expect(() => commentValueLabel('unknown' as RenderedValueName)).toThrow('No comment label for unknown')
    })
})

describe('comments', () => {
    const difference: RenderedDifference = { name: 'horizontal', value: 116, mean: 110, count: 2 }

    it('add the kept-version note only when a version was accepted earlier', () => {
        expect(invalidComment('body-malformed', false)).not.toContain('accepted earlier')
        expect(invalidComment('body-malformed', true)).toMatch(/ The version accepted earlier stays published until a valid edit replaces it\.$/)
        expect(newHeadsetComment(false)).not.toContain('accepted earlier')
        expect(newHeadsetComment(true)).toContain('accepted earlier stays published')
    })

    it('note each rendered value far from the average, with the count of other measures', () => {
        expect(acceptedComment(atlasSubmission, [])).not.toContain('Note for the maintainers')
        expect(acceptedComment(atlasSubmission, [difference])).toContain(
            'horizontal, both eyes: 116.0°, against 110.0° on average over the 2 other measures (6.0° apart)',
        )
    })

    it('stay on one line, as the workflow writes each to a single output', () => {
        const comments = [
            withdrawnComment,
            notFoundComment,
            invalidComment('body-malformed', true),
            newHeadsetComment(true),
            acceptedComment(atlasSubmission, [difference, { ...difference, name: 'turn', count: 1 }]),
        ]

        for (const comment of comments) expect(comment).not.toMatch(/[\r\n]/)
    })
})
