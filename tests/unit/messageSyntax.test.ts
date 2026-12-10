import { describe, expect, it } from 'vitest'
import { parseMessage, pluralCategoriesOf, type ParsedMessage } from '../../src/i18n/compile/messageSyntax'

const parsed = (source: string, language = 'en'): ParsedMessage => {
    const result = parseMessage(source, pluralCategoriesOf(language))

    if (!result.ok) throw new Error(result.problem)
    return result.message
}
const problemOf = (source: string, language = 'en'): string => {
    const result = parseMessage(source, pluralCategoriesOf(language))

    return result.ok ? '' : result.problem
}

describe('parseMessage', () => {
    it('reads text and named arguments, keeping apostrophes, # and line breaks as text', () => {
        const message = parsed("Don't start a line with #.\n{done} of {total}")

        expect(message.parts).toEqual([
            { kind: 'text', text: "Don't start a line with #.\n" },
            { kind: 'argument', name: 'done' },
            { kind: 'text', text: ' of ' },
            { kind: 'argument', name: 'total' },
        ])
        expect([...message.parameters]).toEqual([
            ['done', { kind: 'value' }],
            ['total', { kind: 'value' }],
        ])
    })

    it('reads plurals with exact numbers and #, ordinals and selects', () => {
        const message = parsed(
            '{count, plural, =0 {none} one {# file} other {# files}} {place, selectordinal, one {#st} other {#th}} {eye, select, left {L} right {R} other {}}',
        )

        expect(message.parts[0]).toEqual({
            kind: 'plural',
            name: 'count',
            cases: [
                { key: '=0', parts: [{ kind: 'text', text: 'none' }] },
                { key: 'one', parts: [{ kind: 'number', name: 'count' }, { kind: 'text', text: ' file' }] },
            ],
            other: [{ kind: 'number', name: 'count' }, { kind: 'text', text: ' files' }],
        })
        expect(message.parts[2]).toMatchObject({ kind: 'ordinal', name: 'place' })
        expect([...message.parameters]).toEqual([
            ['count', { kind: 'number' }],
            ['place', { kind: 'number' }],
            ['eye', { kind: 'choice', cases: ['left', 'right'] }],
        ])
    })

    it('lets an argument repeat a plural’s or a select’s parameter, and joins the cases of two selects', () => {
        expect([...parsed('{count} {count, plural, one {file} other {files}}').parameters]).toEqual([['count', { kind: 'number' }]])
        expect([...parsed('{eye, select, left {L} other {}} {eye}').parameters]).toEqual([['eye', { kind: 'choice', cases: ['left'] }]])
        expect([...parsed('{eye, select, left {L} other {}} {eye, select, right {R} other {}}').parameters]).toEqual([
            ['eye', { kind: 'choice', cases: ['left', 'right'] }],
        ])
        expect([...parsed('{count, plural, other {#}} {count, plural, other {#}}').parameters]).toEqual([['count', { kind: 'number' }]])
    })

    it('reads a count formatted as a number', () => {
        const message = parsed('{count, number} of {total}')

        expect(message.parts[0]).toEqual({ kind: 'number', name: 'count' })
        expect([...message.parameters]).toEqual([
            ['count', { kind: 'number' }],
            ['total', { kind: 'value' }],
        ])
    })

    it('checks plural categories against the language', () => {
        expect(parseMessage('{count, plural, few {#} other {#}}', pluralCategoriesOf('pl')).ok).toBe(true)
        expect(problemOf('{count, plural, few {#} other {#}}', 'en')).toContain('is not valid ICU MessageFormat')
    })

    it.each([
        ['unbalanced braces', '{done of', 'is not valid ICU MessageFormat'],
        ['a date', '{when, date, short}', 'formats {when} as date'],
        ['a number skeleton', '{price, number, ::currency/EUR}', 'formats {price} as number'],
        ['a plural offset', '{count, plural, offset:1 one {#} other {#}}', 'offsets {count}'],
        ['a plural without other', '{count, plural, one {file}}', 'needs an "other" case for {count}'],
        ['a select without other', '{eye, select, left {L}}', 'needs an "other" case for {eye}'],
        ['a repeated case', '{eye, select, left {L} left {M} other {}}', 'has the case left of {eye} twice'],
        ['an exact number with a leading zero', '{count, plural, =01 {one} other {#}}', 'has a case "=01" for {count}'],
        ['an upper-case select case', '{eye, select, Left {L} other {}}', 'has a case "Left" for {eye}'],
        ['a one-letter parameter', '{n}', 'names a parameter {n}'],
        ['an upper-case parameter', '{Count}', 'names a parameter {Count}'],
        ['a parameter both plural and select', '{count, plural, other {#}} {count, select, few {F} other {}}', 'both as a number and as a select'],
        ['a select then a plural', '{count, select, few {F} other {}} {count, plural, other {#}}', 'both as a number and as a select'],
        ['an HTML tag', 'Press <b>Start</b>', 'holds markup'],
        ['a closing tag in a case', '{eye, select, left {</i>} other {}}', 'holds markup'],
        ['a tab', 'A\ttab', 'holds a control character'],
    ])('rejects %s', (_case, source, problem) => {
        expect(problemOf(source)).toContain(problem)
    })

    it('keeps comparisons with < and > as text', () => {
        expect(parsed('without < or >').parts).toEqual([{ kind: 'text', text: 'without < or >' }])
    })
})
