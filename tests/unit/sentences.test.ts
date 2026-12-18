import { describe, expect, it } from 'vitest'
import { readMessageFile } from '../../src/i18n/compile/messageFile'
import { parseMessage, pluralCategoriesOf, type MessagePart } from '../../src/i18n/compile/messageSyntax'
import { messages } from '../../src/i18n/generated/en'
import { aroundValue, aroundValues, dotLabel, headsetLines, leftOutSentence } from '../../src/i18n/sentences'
import { readMessageSources } from '../../scripts/messageFiles'

describe('dotLabel', () => {
    it('names a dot’s direction and angle, and the eye of a one-eye angle', () => {
        expect(dotLabel(messages.radar, 'left', 52)).toBe('Left: 52.0°')
        expect(dotLabel(messages.radar, 'down-left', 47.25, 'right')).toBe('Down-left: 47.3°, right eye only')
        expect(dotLabel(messages.radar, 'up', 40, 'left')).toBe('Up: 40.0°, left eye only')
    })
})

describe('leftOutSentence', () => {
    it('lists the directions a measure left out', () => {
        const unsettled = [
            { eye: 'left', direction: 'up-left' },
            { eye: 'right', direction: 'down-down-right' },
        ] as const

        expect(leftOutSentence(messages.measure, unsettled)).toBe(
            "These directions were left out of the measure because your answers there kept changing: left eye, up-left; right eye, down-down-right. They're optional.",
        )
    })
})

describe('headsetLines', () => {
    it('splits each headset message at its line breaks', () => {
        expect(headsetLines(messages.headset)).toEqual({
            head: ['To start, look at the triangle below', 'and hold until its ring fills.'],
            controller: ['To start, point at the triangle below', 'and pull the trigger.'],
            'no-press': ['No trigger pull has reached this page.', 'To answer with your head instead,', 'look at the downward arrow below the dot and hold.'],
        })
    })
})

describe('aroundValue', () => {
    it('gives the words on either side of a value, for an element the template puts there', () => {
        expect(aroundValue((link) => messages.notFound.text({ link }))).toEqual({ before: 'There is no page at this address. ', after: '.' })
        expect(aroundValue((count) => messages.compare.selected({ count, names: 'Beyond, Quest 3' })))
            .toEqual({ before: '', after: ' selected: Beyond, Quest 3' })
    })

    it('keeps the whole message before the value when a language leaves the value out', () => {
        expect(aroundValue(() => 'No value here')).toEqual({ before: 'No value here', after: '' })
    })

    it('words the measure row and the outline note around their value', () => {
        expect(aroundValue((headset) => messages.compare.table.measureRow({ headset, sender: 'amber-kite', issue: 4 }))).toEqual({
            before: '',
            after: ' · amber-kite #4',
        })
        expect(aroundValue((headset) => messages.compare.table.measureRowYours({ headset }))).toEqual({ before: '', after: ' · you' })
        expect(aroundValue((warning) => messages.radar.noteWithWarning({ note: 'Index: model average over 2 FOV Atlas measures', warning }))).toEqual({
            before: 'Index: model average over 2 FOV Atlas measures. ',
            after: '.',
        })
    })
})

describe('aroundValues', () => {
    it('gives each value with the words before it, in the message’s order, and the words after the last', () => {
        const cut = aroundValues(messages.measure.howItGoes.answer, { yes: 'Y', no: 'N', head: 'H', controller: 'C' })

        expect(cut.runs).toEqual([
            { before: 'Can you see the line? Answer ', name: 'yes', value: 'Y' },
            { before: ' (the tick) or ', name: 'no', value: 'N' },
            { before: ' (the cross); the small arrow further down undoes your last answer. With ', name: 'head', value: 'H' },
            { before: ', turn your head a little toward one and hold until its ring fills. With a ', name: 'controller', value: 'C' },
        ])
        expect(cut.after).toBe(', point at one and pull the trigger.')
    })

    it('follows the order a language gives the values, not the order they are passed in', () => {
        const cut = aroundValues(({ first, second }) => `${second} then ${first}.`, { first: 'one', second: 'two' })

        expect(cut).toEqual({ runs: [{ before: '', name: 'second', value: 'two' }, { before: ' then ', name: 'first', value: 'one' }], after: '.' })
    })

    it('gives a value a run of its own each time a language repeats it', () => {
        const cut = aroundValues(({ first }) => `${first} and ${first} again.`, { first: 'one' })

        expect(cut).toEqual({ runs: [{ before: '', name: 'first', value: 'one' }, { before: ' and ', name: 'first', value: 'one' }], after: ' again.' })
    })

    it('keeps the whole message after the values when a language leaves them out', () => {
        expect(aroundValues(() => 'No value here', { first: 'one' })).toEqual({ runs: [], after: 'No value here' })
    })
})

/** Every message the pages cut with `aroundValue` or `aroundValues`, with each parameter they cut it around. */
const cutMessages: readonly (readonly [key: string, parameter: string])[] = [
    ['notFound.text', 'link'],
    ['filters.matchCount', 'matching'],
    ['compare.nothingPublished', 'link'],
    ['compare.selected', 'count'],
    ['compare.table.highestByArea', 'link'],
    ['compare.table.measureRow', 'headset'],
    ['compare.table.measureRowYours', 'headset'],
    ['headsetPage.nothingPublished', 'link'],
    ['radar.noteWithWarning', 'warning'],
    ['addMeasure.page.account', 'command'],
    ['addMeasure.page.createAccount', 'link'],
    ['addMeasure.toolStep.howTo', 'tools'],
    ['addMeasure.toolStep.measureHere', 'link'],
    ['addMeasure.review.withdraw', 'command'],
    ['measure.howItGoes.choose', 'button'],
    ['measure.howItGoes.putOn', 'start'],
    ['measure.howItGoes.putOn', 'head'],
    ['measure.howItGoes.putOn', 'controller'],
    ['measure.howItGoes.answer', 'yes'],
    ['measure.howItGoes.answer', 'no'],
    ['measure.howItGoes.answer', 'head'],
    ['measure.howItGoes.answer', 'controller'],
    ['measure.start.answerModeChoice', 'label'],
    ['measure.finish.createAccount', 'link'],
    ['measure.results.cornerMask', 'state'],
    ['measure.otherTool', 'link'],
    ['howItWorks.why.ceiling', 'lead'],
    ['howItWorks.why.ceiling', 'hmdq'],
    ['howItWorks.why.tools', 'lead'],
    ['howItWorks.why.faces', 'lead'],
    ['howItWorks.oneTool.atlas', 'tool'],
    ['howItWorks.oneTool.vrhp', 'tool'],
    ['howItWorks.oneTool.wimfov', 'tool'],
    ['howItWorks.oneTool.testhmd', 'tool'],
    ['howItWorks.oneTool.why', 'more'],
    ['howItWorks.numbers.horizontal', 'lead'],
    ['howItWorks.numbers.vertical', 'lead'],
    ['howItWorks.numbers.overlap', 'lead'],
    ['howItWorks.numbers.eyeSize', 'lead'],
    ['howItWorks.rendered.atlas', 'tool'],
    ['howItWorks.rendered.vrhp', 'tool'],
    ['howItWorks.rendered.others', 'lead'],
    ['howItWorks.publishing.account', 'account'],
    ['howItWorks.publishing.account', 'command'],
    ['howItWorks.publishing.account', 'addMeasure'],
    ['howItWorks.credits.vrhp', 'tool'],
    ['howItWorks.credits.wimfov', 'tool'],
    ['howItWorks.credits.cockpit', 'photo'],
    ['howItWorks.credits.cockpit', 'licence'],
    ['howItWorks.credits.hmdq', 'hmdq'],
    ['howToolsMeasure.tools.vrhp.marker', 'tool'],
    ['howToolsMeasure.tools.vrhp.angles', 'formula'],
    ['howToolsMeasure.tools.wimfov.marker', 'tool'],
    ['howToolsMeasure.tools.testhmd.app', 'tool'],
    ['howToolsMeasure.tools.testhmd.calibration', 'devlog'],
    ['howToolsMeasure.tools.atlas', 'tool'],
    ['howToolsMeasure.why.line', 'lead'],
    ['howToolsMeasure.why.drawn', 'lead'],
    ['howToolsMeasure.why.eyes', 'lead'],
    ['howToolsMeasure.why.steps', 'lead'],
    ['howToolsMeasure.why.face', 'lead'],
    ['howToolsMeasure.coverage.how', 'setup'],
    ['howToolsMeasure.read.vrhp', 'tool'],
    ['howToolsMeasure.read.vrhp', 'measurePage'],
    ['howToolsMeasure.read.vrhp', 'headsets'],
    ['howToolsMeasure.read.vrhp', 'verified'],
    ['howToolsMeasure.read.wimfov', 'tool'],
    ['howToolsMeasure.read.wimfov', 'app'],
    ['howToolsMeasure.read.wimfov', 'results'],
    ['howToolsMeasure.read.wimfov', 'renderer'],
    ['howToolsMeasure.read.wimfov', 'utils'],
    ['howToolsMeasure.read.testhmd', 'tool'],
    ['howToolsMeasure.read.testhmd', 'page'],
    ['howToolsMeasure.read.testhmd', 'devlog'],
]

/** How many times `name` is worded along each path through the selects and plurals of `parts`. */
function timesWorded(parts: readonly MessagePart[], name: string): Set<number> {
    let totals = new Set([0])

    for (const part of parts) {
        const partTimes =
            part.kind === 'argument'
                ? new Set([part.name === name ? 1 : 0])
                : part.kind === 'text' || part.kind === 'number'
                    ? new Set([0])
                    : new Set([...part.cases.map((choice) => choice.parts), part.other].flatMap((branch) => [...timesWorded(branch, name)]))

        totals = new Set([...totals].flatMap((total) => [...partTimes].map((times) => total + times)))
    }
    return totals
}

describe('the messages cut around a value', () => {
    it.each(readMessageSources(process.cwd()))('word their value exactly once in $path, so no part of the message is lost', ({ path, text }) => {
        const file = readMessageFile(path, text)

        if (!file.ok) throw new Error(file.problems.join('\n'))

        for (const [key, parameter] of cutMessages) {
            const parsed = parseMessage(file.value.messages.get(key) ?? '', pluralCategoriesOf(file.value.language))

            if (!parsed.ok) throw new Error(`${path} "${key}" ${parsed.problem}`)
            expect([key, [...timesWorded(parsed.message.parts, parameter)]]).toEqual([key, [1]])
        }
    })

    it('finds a value worded twice, or in only some cases', () => {
        const timesIn = (source: string): number[] => {
            const parsed = parseMessage(source, pluralCategoriesOf('en'))

            return parsed.ok ? [...timesWorded(parsed.message.parts, 'link')] : []
        }

        expect(timesIn('{link} and {link}')).toEqual([2])
        expect(timesIn('{eye, select, left {{link}} other {none}}')).toEqual([1, 0])
        expect(timesIn('{eye, select, left {{link}} other {{link}}}')).toEqual([1])
    })
})
