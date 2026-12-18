import { describe, expect, it } from 'vitest'
import { messages } from './allMessages'
import { howToolsMeasureWords } from '../../src/pages/howItWorks/howToolsMeasureWords'

const words = howToolsMeasureWords(messages.howToolsMeasure)

describe('howToolsMeasureWords', () => {
    it('opens each tool with its name in bold, a link to its site for the other tools', () => {
        const openings = Object.values(words.tools).map((paragraphs) => paragraphs[0]?.runs[0])

        expect(openings.map((run) => [run?.value, run?.look])).toEqual([
            ['VR Headset Picker', { tag: 'b', link: { href: 'https://vrheadsetpicker.com/', newTab: true } }],
            ['WIMFOV', { tag: 'b', link: { href: 'https://boll.itch.io/wimfov', newTab: true } }],
            ['TestHMD', { tag: 'b', link: { href: 'https://knob2001.itch.io/testhmd', newTab: true } }],
            ['FOV Atlas', { tag: 'b' }],
        ])
    })

    it('keeps a paragraph with no value whole', () => {
        expect(words.tools.vrhp[1]).toEqual({ runs: [], after: messages.howToolsMeasure.tools.vrhp.answers })
    })

    it('starts each reason with its name in bold', () => {
        expect(Object.values(words.why).map((reason) => reason.runs[0]?.value)).toEqual([
            'Long line or short line.',
            'Seen or drawn.',
            'How the two eyes combine.',
            'Steps and rounding.',
            'Face, fit and gaze.',
        ])
    })
})
