import { describe, expect, it } from 'vitest'
import { messages } from '../../src/i18n/generated/en'
import { answerModeChoicesWords, createAccountWords, howItGoesWords } from '../../src/pages/measure/measurePageWords'

const words = messages.measure

describe('howItGoesWords', () => {
    const steps = howItGoesWords(words)

    it('cuts the first step around the start button’s label', () => {
        expect(steps.choose).toEqual({
            runs: [{ before: 'Choose how you answer, then press ', value: 'Start in the headset', look: { tag: 'b' } }],
            after: '.',
        })
    })

    it('cuts putting the headset on around the start target and the answer modes, in the message’s order', () => {
        expect(steps.putOn.runs.map((run) => run.value)).toEqual(['Start', 'Head', 'Controller'])
        expect(steps.putOn.runs.at(0)?.before).toBe('Put the headset on. Below the dot in the middle is a ')
        expect(steps.putOn.after).toBe(', point at it and pull the trigger. The questions start only then.')
        expect(steps.putOn.runs.every((run) => run.look.tag === 'b')).toBe(true)
    })

    it('cuts answering around both answers and the answer modes', () => {
        expect(steps.answer.runs.map((run) => run.value)).toEqual(['Yes', 'No', 'Head', 'Controller'])
        expect(steps.answer.after).toBe(', point at one and pull the trigger.')
    })
})

describe('createAccountWords', () => {
    it('links GitHub’s sign-up in a new tab', () => {
        const [run] = createAccountWords(words).runs

        expect(run?.value).toBe(words.finish.createAccountLink)
        expect(run?.look).toEqual({ link: { href: 'https://github.com/signup', newTab: true } })
    })
})

describe('answerModeChoicesWords', () => {
    it('words each answer mode’s choice around its name', () => {
        expect(answerModeChoicesWords(words)).toEqual({
            head: { label: 'Head', before: '', after: `: ${words.answerModes.head.how}` },
            controller: { label: 'Controller', before: '', after: `: ${words.answerModes.controller.how}` },
        })
    })
})
