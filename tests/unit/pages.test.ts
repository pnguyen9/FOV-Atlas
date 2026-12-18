// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import FaceFitDrawing from '../../src/components/FaceFitDrawing.vue'
import MatchCount from '../../src/components/MatchCount.vue'
import MeasurePreview from '../../src/components/MeasurePreview.vue'
import HomePage from '../../src/pages/HomePage.vue'
import HowItWorksPage from '../../src/pages/HowItWorksPage.vue'
import HowToolsMeasurePage from '../../src/pages/HowToolsMeasurePage.vue'
import NotFoundPage from '../../src/pages/NotFoundPage.vue'
import { parseWimfovPoints } from '../../src/lib/wimfov'
import { wimfovPoints } from './fixtures'
import { providedMessages } from './visitState'

/** The messages the app provides to every page. */
const withMessages = { provide: providedMessages }

describe('HomePage', () => {
    it('sends people where they want to go, with no table up front', () => {
        const wrapper = mount(HomePage, { global: withMessages })

        expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toEqual(['#compare', '#compare/radar', '#measure', '#submit', '#method'])
        expect(wrapper.find('table').exists()).toBe(false)
    })
})

describe('HowItWorksPage', () => {
    const text = mount(HowItWorksPage, { global: withMessages }).text()

    it('credits the work it builds on', () => {
        expect(text).toContain('heavily inspired by VR Headset Picker')
        expect(text).toContain('radar chart is inspired by WIMFOV')
        expect(text).toContain('Reddit user Heliosurge')
        expect(text).toContain('No GitHub account? You can still measure')
    })

    it('shows the eye-depth answers in the form’s words', () => {
        expect(text).toContain('Deep-setEyes sit well behind the brow')
    })

    it('scrolls to the credits when the address names them', async () => {
        const scrollIntoView = vi.fn()

        Element.prototype.scrollIntoView = scrollIntoView
        const wrapper = mount(HowItWorksPage, { global: withMessages, props: { section: null } })

        expect(scrollIntoView).not.toHaveBeenCalled()
        await wrapper.setProps({ section: 'credits' })
        expect(scrollIntoView).toHaveBeenCalledTimes(1)
        expect(scrollIntoView.mock.contexts[0]).toBe(wrapper.find('section').element)
        await wrapper.setProps({ section: 'highest' })
        expect((scrollIntoView.mock.contexts[1] as HTMLElement | undefined)?.textContent).toContain('their highest is the measure in which either eye sees')
    })

    it('keeps every tool apart', () => {
        expect(text).toContain('never converted into one another and never averaged')
    })

    it('separates driver tuning from fit', () => {
        expect(text).toContain("doesn't change how the headset fits your face")
    })

    it('phrases filters about fit and explains withdrawing', () => {
        expect(text).toContain('people whose headset probably fits them the way it fits you')
        expect(text).toContain('/withdraw')
        expect(text.toLowerCase()).not.toContain('corner mask')
    })

    it('opens other sites in a new tab and its own pages in place', () => {
        const links = mount(HowItWorksPage, { global: withMessages }).findAll('a')
        const addMeasure = links.find((link) => link.attributes('href') === '#submit')

        expect(addMeasure?.text()).toBe('Add a measure')
        expect(addMeasure?.attributes('target')).toBeUndefined()
        const toolsPage = links.find((link) => link.attributes('href') === '#method/tools')

        expect(toolsPage?.text()).toBe('Read how each tool measures, from its code')
        expect(toolsPage?.attributes('target')).toBeUndefined()
        expect(links.filter((link) => link.attributes('href')?.startsWith('https://')).map((link) => link.attributes('target'))).toEqual(Array(10).fill('_blank'))
    })

    it('shows each tool’s name in bold, the withdraw comment as code', () => {
        const wrapper = mount(HowItWorksPage, { global: withMessages })

        expect(wrapper.findAll('b').map((bold) => bold.text())).toContain('VR Headset Picker')
        expect(wrapper.find('code').text()).toBe('/withdraw')
    })
})

describe('HowToolsMeasurePage', () => {
    const wrapper = mount(HowToolsMeasurePage, { global: withMessages })

    it('explains each tool, FOV Atlas last, then why their numbers differ', () => {
        expect(wrapper.findAll('h2').map((heading) => heading.text())).toEqual([
            'How each tool works',
            'Why the same headset gets different numbers',
            "WIMFOV's “Full sphere coverage” is a share of the whole sphere",
            'What was read',
        ])
        expect(wrapper.findAll('section.tool').map((tool) => tool.find('b').text())).toEqual(['VR Headset Picker', 'WIMFOV', 'TestHMD', 'FOV Atlas'])
        expect(wrapper.findAll('li b').map((lead) => lead.text())).toContain('Long line or short line.')
    })

    it('shows the code it quotes as code', () => {
        expect(wrapper.findAll('code').map((quoted) => quoted.text())).toEqual(['atan((ndc + m[8]) / m[0])', 'new FovRenderer(canvasArea, 800, 0, 16, 180)'])
    })

    it('links every source it read in a new tab', () => {
        const external = wrapper.findAll('a').filter((link) => link.attributes('href')?.startsWith('https://'))

        expect(external).toHaveLength(13)
        expect(external.map((link) => link.attributes('target'))).toEqual(Array(13).fill('_blank'))
        expect(external.map((link) => link.attributes('href'))).toContain('https://vrheadsetpicker.com/headset-data/headsets.json')
    })
})

describe('NotFoundPage', () => {
    it('links home', () => {
        expect(mount(NotFoundPage, { global: withMessages }).find('a').attributes('href')).toBe('#home')
    })
})

describe('FaceFitDrawing', () => {
    it('sets the eye further back the deeper it is', () => {
        const eyeX = (value: 'deep-set' | 'almost-flush'): number =>
            Number(mount(FaceFitDrawing, { props: { feature: 'eye-depth', value } }).find('ellipse').attributes('cx'))

        expect(eyeX('deep-set')).toBeLessThan(eyeX('almost-flush'))
    })

    it('draws a nose bridge without the brow line', () => {
        const wrapper = mount(FaceFitDrawing, { props: { feature: 'nose-bridge', value: 'high' } })

        expect(wrapper.find('line').exists()).toBe(false)
        expect(wrapper.find('path').attributes('d')).toContain('M80 20')
    })
})

describe('MeasurePreview', () => {
    const parsed = parseWimfovPoints(wimfovPoints)

    if (!parsed.ok) throw new Error(parsed.error)

    it('draws both eyes and the binocular figures', () => {
        const wrapper = mount(MeasurePreview, { global: withMessages, props: { measures: parsed.measures } })
        const [left, right] = wrapper.findAll('polygon').map((polygon) => polygon.attributes('points') ?? '')

        expect(left?.split(' ')).toHaveLength(16)
        // Up comes first, straight above the centre: 38° on a 90° scale.
        expect(left?.split(' ')[0]).toBe('0.0,-38.0')
        expect(right).not.toBe(left)
        expect(wrapper.findAll('dd').map((value) => value.text())).toEqual(['99.0°', '89.0°', '81.0°'])
        expect(wrapper.findAll('circle')).toHaveLength(3)
    })

    it('widens the scale for angles past 90°, skipping directions a tool lacks', () => {
        const measures = { left: { left: 120, up: 40, down: 40 }, right: { right: 50, up: 40, down: 40 } }
        const wrapper = mount(MeasurePreview, { global: withMessages, props: { measures } })

        expect(wrapper.findAll('circle')).toHaveLength(4)
        expect(wrapper.findAll('polygon')[0]?.attributes('points')?.split(' ')).toHaveLength(3)
        expect(wrapper.findAll('dt').map((label) => label.text())).toEqual(['Horizontal', 'Vertical'])
    })
})

describe('MatchCount', () => {
    it('writes both counts as numbers of the language, the matching one in bold', () => {
        const wrapper = mount(MatchCount, { global: withMessages, props: { counts: { matching: 1234, total: 1234, toolName: 'WIMFOV' } } })

        expect(wrapper.find('b').text()).toBe('1,234')
        expect(wrapper.text()).toBe('1,234 of 1,234 WIMFOV measures match')
    })
})
