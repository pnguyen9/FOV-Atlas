import { describe, expect, it } from 'vitest'
import { maximumFileLength, maximumKeyLength, maximumMessageLength, readMessageFile } from '../../src/i18n/compile/messageFile'

const path = 'messages/en.json'
const problemsOf = (text: string, filePath = path): readonly string[] => {
    const read = readMessageFile(filePath, text)

    return read.ok ? [] : read.problems
}

describe('readMessageFile', () => {
    it('reads the messages and descriptions in file order, with the language of the file name', () => {
        const read = readMessageFile(
            path,
            JSON.stringify({
                '@radar': 'The chart.',
                'radar.directionNames.up-left': 'Up-left',
                'addMeasure.stepNames.0': 'Tool',
                '@radar.dotLabel': 'A dot.',
                'radar.dotLabel': '{direction}: {degrees}',
            }),
        )

        expect(read.ok).toBe(true)

        if (!read.ok) return
        expect(read.value.language).toBe('en')
        expect([...read.value.messages]).toEqual([
            ['radar.directionNames.up-left', 'Up-left'],
            ['addMeasure.stepNames.0', 'Tool'],
            ['radar.dotLabel', '{direction}: {degrees}'],
        ])
        expect([...read.value.descriptions]).toEqual([
            ['radar', 'The chart.'],
            ['radar.dotLabel', 'A dot.'],
        ])
    })

    it.each([
        ['a name that is no language code', 'messages/english.json', '{}', 'named after a language code'],
        ['a language without plural rules', 'messages/qqq.json', '{}', 'names qqq, a language without plural rules'],
        ['a path with a line break', 'messages/\nen.json', '{}', 'must be a path of letters'],
        ['a path with a space', 'my messages/en.json', '{}', 'must be a path of letters'],
        ['a file too long', path, `{"area.key": "${'a'.repeat(maximumFileLength)}"}`, 'is longer than'],
        ['text that is not JSON', path, '{"area.key": ', 'is not valid JSON'],
        ['an array', path, '["area.key"]', 'one JSON object'],
        ['null', path, 'null', 'one JSON object'],
        ['a repeated key', path, '{"area.key": "One", "area.key": "Two"}', 'has "area.key" more than once'],
        ['a value that is not a string', path, '{"area.key": 1}', '"area.key" must be a string'],
        ['a message too long', path, JSON.stringify({ 'area.key': 'a'.repeat(maximumMessageLength + 1) }), 'is longer than'],
        ['a key too long', path, JSON.stringify({ [`area.${'a'.repeat(maximumKeyLength)}`]: 'Words' }), 'is longer than'],
        ['a key without an area', path, '{"home": "Home"}', 'needs an area and a name'],
        ['an area that is a number', path, '{"0.home": "Home"}', 'dotted segments'],
        ['an empty segment', path, '{"area..home": "Home"}', 'dotted segments'],
        ['an upper-case start', path, '{"Area.home": "Home"}', 'dotted segments'],
        ['an underscore', path, '{"area.__proto__": "Home"}', 'dotted segments'],
        ['a trailing hyphen', path, '{"area.up-": "Up"}', 'dotted segments'],
        ['a double hyphen', path, '{"area.up--left": "Up"}', 'dotted segments'],
        ['a number with a leading zero', path, '{"area.01": "One"}', 'dotted segments'],
        ['a number of seven digits', path, '{"area.1000000": "One"}', 'dotted segments'],
        ['a key that is also a group', path, '{"area.key": "A", "area.key.more": "B"}', '"area.key" is both a message and the group of "area.key.more"'],
        ['a description of nothing', path, '{"@area.other": "Words", "area.key": "A"}', '"@area.other" describes no message or group'],
        ['a description closing a comment', path, '{"@area.key": "Ends */ here", "area.key": "A"}', 'must not contain "*/"'],
        ['a description with a bad key', path, '{"@Area": "Words", "area.key": "A"}', 'dotted segments'],
    ])('rejects %s, naming the file', (_case, filePath, text, problem) => {
        const problems = problemsOf(text, filePath)

        expect(problems.some((found) => found.startsWith(`${filePath} `) && found.includes(problem))).toBe(true)
    })

    it('accepts a repeated key in a value without counting it as a key', () => {
        expect(problemsOf(JSON.stringify({ 'area.one': '"area.two": quoted', 'area.two': 'Two' }))).toEqual([])
    })
})
