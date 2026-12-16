// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import AddMeasurePage from '../../src/pages/AddMeasurePage.vue'
import HeadsetStep from '../../src/pages/addMeasure/HeadsetStep.vue'
import ReviewStep from '../../src/pages/addMeasure/ReviewStep.vue'
import SetupStep from '../../src/pages/addMeasure/SetupStep.vue'
import ValuesStep from '../../src/pages/addMeasure/ValuesStep.vue'
import { draftKey, startOverKey, useDraft } from '../../src/pages/addMeasure/draftContext'
import { emptyDraft, type MeasureDraft } from '../../src/lib/measureDraft'
import { encodeMeasureParameter, encodeMeasureText, maximumMeasureTextLength, parseMeasureInput, parseMeasureText } from '../../src/lib/measureFile'
import { wimfovResultLink } from '../../src/lib/wimfov'
import { atlasSubmission, encodeVrhpPayload, testHmdSubmission, wimfovPoints, wimfovResultId } from './fixtures'
import { buttonNamed } from './pageQueries'
import { freshVisitState, providedPageBrowser, type VisitState } from './visitState'

const vrhpLink = (parts = {}): string =>
    `https://vrheadsetpicker.com/measure-your-fov/results?results=${encodeVrhpPayload(parts)}`

function mountStep(
    component: object,
    changes: Partial<MeasureDraft> = {},
    startOver?: () => void,
): { wrapper: VueWrapper; draft: MeasureDraft } {
    const draft = reactive({ ...emptyDraft(), ...changes })
    const steps = startOver === undefined ? { [draftKey as symbol]: draft } : { [draftKey as symbol]: draft, [startOverKey as symbol]: startOver }
    const provide = { ...visitProvide, ...steps }
    const wrapper = mount(component, { global: { provide } })

    return { wrapper, draft }
}

const nextButton = (wrapper: VueWrapper) => wrapper.findAll('.step-buttons button').at(-1)
const heading = (wrapper: VueWrapper): string => wrapper.find('.wizard section h2').text()

async function next(wrapper: VueWrapper): Promise<void> {
    await nextButton(wrapper)?.trigger('click')
}

async function fillFaceAndSetup(wrapper: VueWrapper): Promise<void> {
    await wrapper.find('input[name="eye-depth"][value="in-between"]').setValue()
    await wrapper.find('input[name="nose-bridge"][value="low"]').setValue()
    await next(wrapper)
    await wrapper.find('input[name="gaze"][value="free"]').setValue()
    await next(wrapper)
}

// The browser behind "Save as a file" and the copy buttons, watched by the tests.
const fileUrlOf = vi.fn<(text: string, mediaType: string) => string>()
const releaseFileUrl = vi.fn<(url: string) => void>()
const copyText = vi.fn<(text: string) => Promise<void>>()
let visit: VisitState
/** The visit in the browser above, for `mount`'s `global.provide`. */
let visitProvide: Record<symbol, unknown>

beforeEach(() => {
    fileUrlOf.mockReset().mockReturnValue('blob:measure')
    releaseFileUrl.mockReset()
    copyText.mockReset().mockResolvedValue(undefined)
    visit = freshVisitState()
    visitProvide = { ...visit.provide, ...providedPageBrowser({ fileUrlOf, releaseFileUrl, copyText }) }
})

describe('AddMeasurePage', () => {
    it('says up front that a GitHub account is needed and how to withdraw', () => {
        const wrapper = mount(AddMeasurePage, { global: { provide: visitProvide } })

        expect(wrapper.find('.note').text()).toBe(
            'Publishing a measure needs a free GitHub account: measures are published as GitHub issues, ' +
            'and a /withdraw comment on the issue removes yours later. ' +
        "Create an account before you start if you don't have one. " +
        'No account? Choose “Compare only” at the last step: your measure shows next to the others until you leave or reload the page.',
        )
        expect(wrapper.find('.note code').text()).toBe('/withdraw')
        expect(wrapper.find('.note a[href="https://github.com/signup"]').text()).toBe('Create an account')
    })

    it('links each tool’s site, then measuring here', () => {
        const wrapper = mount(AddMeasurePage, { global: { provide: visitProvide } })
        const howTo = wrapper.findAll('.step-fieldset p').at(-1)

        expect(howTo?.text()).toBe(
            "Haven't measured yet? Each tool explains how on its own site: VR Headset Picker, WIMFOV, TestHMD. " +
        'Or measure right here with FOV Atlas, which asks the same questions when you finish.',
        )
        expect(howTo?.findAll('a').map((link) => link.attributes('href'))).toEqual([
            'https://vrheadsetpicker.com/',
            'https://boll.itch.io/wimfov',
            'https://knob2001.itch.io/testhmd',
            '#measure',
        ])
    })

    it('offers only the tools whose results are imported', () => {
        const wrapper = mount(AddMeasurePage, { global: { provide: visitProvide } })

        expect(wrapper.findAll('input[name="tool"]').map((input) => input.attributes('value'))).toEqual(['vrhp', 'wimfov', 'testhmd'])
    })

    it('walks a VR Headset Picker link to a prefilled GitHub issue', async () => {
        const wrapper = mount(AddMeasurePage, { global: { provide: visitProvide }, attachTo: document.body })

        expect(nextButton(wrapper)?.attributes('disabled')).toBeDefined()
        expect(wrapper.findAll('.step-list button')[1]?.attributes('disabled')).toBeDefined()
        await wrapper.find('input[value="vrhp"]').setValue()
        await next(wrapper)
        expect(heading(wrapper)).toBe('VR Headset Picker share link')
        expect(document.activeElement).toBe(wrapper.find('.wizard section').element)
        await wrapper.find('.wizard textarea').setValue(vrhpLink())
        expect(wrapper.text()).toContain('It names the headset “Bigscreen Beyond 2”')
        await next(wrapper)
        expect(heading(wrapper)).toBe('Which headset?')
        expect(wrapper.text()).toContain('Preselected from the VR Headset Picker link')
        expect((wrapper.findAll('select')[1]?.element as HTMLSelectElement).value).toBe('bigscreen-beyond-2')
        await next(wrapper)
        await fillFaceAndSetup(wrapper)
        expect(heading(wrapper)).toBe('Review')
        expect(wrapper.findAll('.step-buttons button')).toHaveLength(1)
        const link = wrapper.find('a.button')

        expect(link.text()).toContain('Open on GitHub')
        const parameters = new URL(link.attributes('href') ?? '').searchParams

        expect(parameters.get('measure')).toBe(`https://vrheadsetpicker.com/measure-your-fov/results?results=${encodeVrhpPayload()}`)
        expect(parameters.get('headset')).toBe('bigscreen-beyond-2')
        expect(parameters.get('gaze')).toBe('free')
        expect(wrapper.find('pre').text()).toContain('### Measuring tool')
        wrapper.unmount()
    })

    it('goes back, and jumps only to steps already reachable', async () => {
        const wrapper = mount(AddMeasurePage, { global: { provide: visitProvide } })

        await wrapper.find('input[value="testhmd"]').setValue()
        await next(wrapper)
        await wrapper.findAll('.step-buttons button')[0]?.trigger('click')
        expect(heading(wrapper)).toBe('Which tool did you measure with?')
        await wrapper.findAll('.step-list button')[1]?.trigger('click')
        expect(heading(wrapper)).toBe('TestHMD angles')
        await wrapper.findAll('.step-list button')[4]?.trigger('click')
        expect(heading(wrapper)).toBe('TestHMD angles')
    })
})

describe('useDraft', () => {
    it('refuses to run outside the page', () => {
        expect(() => mount({ setup: () => useDraft(), render: () => null })).toThrow('needs the draft')
    })
})

describe('ValuesStep', () => {
    it('explains a damaged VR Headset Picker link', () => {
        const { wrapper } = mountStep(ValuesStep, { tool: 'vrhp', vrhpLink: 'https://vrheadsetpicker.com/?results=AAAA' })

        expect(wrapper.find('.problem').text()).toContain('cut off')
    })

    it('reads a link without a headset name', () => {
        const { wrapper } = mountStep(ValuesStep, { tool: 'vrhp', vrhpLink: vrhpLink({ name: null, id: null }) })

        expect(wrapper.text()).toContain('Link read.')
        expect(wrapper.text()).not.toContain('It names')
        expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    })

    it('accepts a WIMFOV read-only link without a preview', () => {
        const { wrapper } = mountStep(ValuesStep, { tool: 'wimfov', wimfovLink: wimfovResultLink(wimfovResultId) })

        expect(wrapper.text()).toContain('Read-only link accepted')
        expect(wrapper.find('svg').exists()).toBe(false)
    })

    it('refuses a WIMFOV edit link with the reason', () => {
        const { wrapper } = mountStep(ValuesStep, { tool: 'wimfov', wimfovLink: 'https://andreasaronsson.com/!apps/wimfov/?edit=12ab' })

        expect(wrapper.find('.problem').text()).toContain('anyone with it can change or delete')
    })

    it('previews pasted WIMFOV points', async () => {
        const { wrapper, draft } = mountStep(ValuesStep, { tool: 'wimfov' })

        await wrapper.find('input[value="points"]').setValue()
        expect(draft.wimfovInput).toBe('points')
        await wrapper.find('textarea').setValue(wimfovPoints)
        expect(wrapper.findAll('polygon')).toHaveLength(2)
    })

    it('takes TestHMD angles typed by hand', async () => {
        const { wrapper, draft } = mountStep(ValuesStep, { tool: 'testhmd' })
        const [horizontal, vertical] = wrapper.findAll('input')

        await horizontal?.setValue('102.5')
        await vertical?.setValue('9x')
        expect(draft.testHmdHorizontal).toBe('102.5')
        expect(wrapper.find('.problem').text()).toContain('one decimal place at most')
    })
})

describe('HeadsetStep', () => {
    it('picks a model of the chosen brand', async () => {
        const { wrapper, draft } = mountStep(HeadsetStep, { tool: 'wimfov' })

        expect(wrapper.findAll('select')).toHaveLength(1)
        await wrapper.find('select').setValue('Meta')
        expect(draft.headset).toBe('')
        await wrapper.findAll('select')[1]?.setValue('meta-quest-3')
        expect(draft.headset).toBe('meta-quest-3')
    })

    it('selects the only model of a brand at once', async () => {
        const { wrapper, draft } = mountStep(HeadsetStep, { tool: 'wimfov' })

        await wrapper.find('select').setValue('Apple')
        expect(draft.headset).toBe('apple-vision-pro')
    })

    it('takes a typed name for a headset the list lacks', async () => {
        const { wrapper, draft } = mountStep(HeadsetStep, { tool: 'testhmd' })

        await wrapper.find('select').setValue('other')
        expect(draft.headset).toBe('other')
        await wrapper.find('input').setValue('Boba <3>')
        expect(wrapper.find('.problem').text()).toContain('plain text')
    })
})

describe('SetupStep', () => {
    it('shows each problem next to its field', () => {
        const { wrapper } = mountStep(SetupStep, { tuningDetails: '<b>', ipd: '20', facialInterface: '<i>', note: '# title' })

        expect(wrapper.findAll('.problem')).toHaveLength(4)
    })

    it('records the tuning flags', async () => {
        const { wrapper, draft } = mountStep(SetupStep)
        const [modded, tuned] = wrapper.findAll('input[type="checkbox"]')

        await modded?.setValue(true)
        await tuned?.setValue(true)
        expect([draft.physicallyModded, draft.driverTuned]).toEqual([true, true])
        const [details, ipd, facialInterface] = wrapper.findAll('input[type="text"]')

        await details?.setValue('Large FOV')
        await ipd?.setValue('63.5')
        await facialInterface?.setValue('stock')
        await wrapper.find('textarea').setValue('A note')
        expect([draft.tuningDetails, draft.ipd, draft.facialInterface, draft.note]).toEqual(['Large FOV', '63.5', 'stock', 'A note'])
    })
})

describe('ReviewStep', () => {
    const complete: Partial<MeasureDraft> = {
        brand: 'other',
        headset: 'other',
        otherHeadsetName: 'Boba 3',
        eyeDepth: 'deep-set',
        noseBridge: 'high',
        gaze: 'fixed',
        driverTuned: true,
        ipd: '64',
        note: 'Measured twice',
    }

    it('summarises the form and says WIMFOV values are read later', () => {
        const { wrapper } = mountStep(ReviewStep, { ...complete, tool: 'wimfov', wimfovLink: wimfovResultLink(wimfovResultId) })
        const text = wrapper.text()

        expect(text).toContain('Boba 3 (not listed yet)')
        expect(text).toContain('Stared ahead')
        expect(text).toContain('64 mm')
        expect(text).toContain('read from the WIMFOV link')
        expect(wrapper.findAll('ul.small li')[1]?.text()).toBe('To remove it later, comment /withdraw on the issue.')
    })

    it('names a catalog headset and a free gaze', () => {
        const { wrapper } = mountStep(ReviewStep, {
            ...complete,
            tool: 'testhmd',
            testHmdHorizontal: '100',
            testHmdVertical: '90',
            brand: 'HTC',
            headset: 'htc-vive',
            otherHeadsetName: '',
            gaze: 'free',
        })

        expect(wrapper.text()).toContain('HTC Vive')
        expect(wrapper.text()).toContain('Looked around')
        expect(wrapper.text()).not.toContain('read from the WIMFOV link')
    })

    it('refuses an incomplete form', () => {
        const { wrapper } = mountStep(ReviewStep, { tool: null })

        expect(wrapper.find('.problem').text()).toContain('isn\'t finished')
        expect(wrapper.find('a.button').exists()).toBe(false)
    })

    it('refuses a form too long for a GitHub link', () => {
        const wide = '€'.repeat(200)
        const { wrapper } = mountStep(ReviewStep, {
            ...complete,
            tool: 'wimfov',
            wimfovInput: 'points',
            wimfovPoints,
            tuningDetails: wide,
            facialInterface: wide,
            note: '€'.repeat(500),
        })

        expect(wrapper.find('.problem').text()).toContain('too long')
    })

    const keptTestHmd: Partial<MeasureDraft> = {
        ...complete,
        tool: 'testhmd',
        testHmdHorizontal: '100',
        testHmdVertical: '90',
    }

    it('saves the measure as a file without publishing it', async () => {
        const { wrapper, draft } = mountStep(ReviewStep, keptTestHmd)
        const link = wrapper.find('a[download]')

        expect(link.attributes('href')).toBe('blob:measure')
        expect(link.attributes('download')).toBe('fov-atlas-other-testhmd.json')
        const [text, mediaType] = fileUrlOf.mock.calls[0] ?? []

        expect(mediaType).toBe('application/json')
        expect(parseMeasureText(text ?? '').ok).toBe(true)
        draft.note = 'Changed'
        await flushPromises()
        expect(releaseFileUrl).toHaveBeenCalledWith('blob:measure')
        wrapper.unmount()
        expect(releaseFileUrl).toHaveBeenCalledTimes(2)
    })

    it('copies the measure as a link or as text', async () => {
        const { wrapper } = mountStep(ReviewStep, keptTestHmd)
        const [copyLinkButton, copyTextButton] = wrapper.findAll('.keep-buttons button')

        await copyLinkButton?.trigger('click')
        await flushPromises()
        expect(parseMeasureInput(copyText.mock.calls[0]?.[0] ?? '').ok).toBe(true)
        expect(wrapper.text()).toContain('Link copied')
        await copyTextButton?.trigger('click')
        await flushPromises()
        expect(parseMeasureText(copyText.mock.calls[1]?.[0] ?? '').ok).toBe(true)
        expect(wrapper.text()).toContain('Text copied')
    })

    it('shows the text to copy by hand when the clipboard is refused', async () => {
        copyText.mockRejectedValue(new Error('denied'))
        const { wrapper } = mountStep(ReviewStep, keptTestHmd)

        await wrapper.findAll('.keep-buttons button')[1]?.trigger('click')
        await flushPromises()
        expect(wrapper.text()).toContain("didn't allow copying")
        expect(parseMeasureText((wrapper.find('textarea').element).value).ok).toBe(true)
    })

    it('explains why a WIMFOV read-only link cannot be kept', () => {
        const { wrapper } = mountStep(ReviewStep, { ...complete, tool: 'wimfov', wimfovLink: wimfovResultLink(wimfovResultId) })

        expect(wrapper.find('a[download]').exists()).toBe(false)
        expect(wrapper.text()).toContain('paste the points of the result')
        expect(fileUrlOf).not.toHaveBeenCalled()
    })

    it('keeps nothing before the form is complete', () => {
        const { wrapper } = mountStep(ReviewStep, { tool: null })

        expect(wrapper.text()).toContain('Complete the steps above to compare only')
    })
})

describe('ReviewStep compare only', () => {
    const listed: Partial<MeasureDraft> = {
        tool: 'testhmd',
        testHmdHorizontal: '100',
        testHmdVertical: '90',
        brand: 'Bigscreen',
        headset: 'bigscreen-beyond-2',
        eyeDepth: 'deep-set',
        noseBridge: 'high',
        gaze: 'fixed',
    }

    it('adds the measure for this tab only, then offers where to go', async () => {
        const startOver = vi.fn<() => void>()
        const { wrapper } = mountStep(ReviewStep, listed, startOver)

        expect(wrapper.text()).toContain('It disappears when you reload or leave the page.')
        await buttonNamed(wrapper, 'Compare only').trigger('click')
        expect(visit.localMeasures.localEntriesOf('testhmd', 'bigscreen-beyond-2')).toHaveLength(1)
        expect(wrapper.find('[role="status"]').text()).toBe('Added. Where next?')
        const [table, radar] = wrapper.findAll('.next-buttons a')

        expect([table?.attributes('href'), radar?.attributes('href')]).toEqual(['#compare', '#compare/radar'])
        table?.element.addEventListener('click', (event) => {
            event.preventDefault()
        })
        await table?.trigger('click')
        expect(visit.compareState.tool).toBe('testhmd')
        expect(visit.compareState.picks.map((pick) => pick.key)).toEqual(['bigscreen-beyond-2'])
        await buttonNamed(wrapper, 'Add another').trigger('click')
        expect(startOver).toHaveBeenCalled()
    })

    it('offers no "Add another" outside the "Add a measure" page', async () => {
        const { wrapper } = mountStep(ReviewStep, listed)

        await buttonNamed(wrapper, 'Compare only').trigger('click')
        expect(wrapper.text()).not.toContain('Add another')
    })

    it('needs a headset from the list, though the measure can still be saved', () => {
        const { wrapper } = mountStep(ReviewStep, { ...listed, brand: 'other', headset: 'other', otherHeadsetName: 'Boba 3' })

        expect(wrapper.text()).toContain('Compare only needs a headset from the list')
        expect(wrapper.find('a[download]').exists()).toBe(true)
    })
})

describe('AddMeasurePage with a saved measure', () => {
    const card = (wrapper: VueWrapper) => wrapper.find('.saved-card')
    const open = async (wrapper: VueWrapper, text: string): Promise<void> => {
        await card(wrapper).find('textarea').setValue(text)
        await card(wrapper).find('button').trigger('click')
    }

    it('opens one from the address on its review, once, and starts over', async () => {
        const measure = encodeMeasureParameter(atlasSubmission)
        const wrapper = mount(AddMeasurePage, { global: { provide: visitProvide }, props: { measure } })

        await flushPromises()
        expect(card(wrapper).text()).toContain('FOV Atlas on the Bigscreen Beyond 2.')
        expect(heading(wrapper)).toBe('Review')
        expect(wrapper.findAll('.step-list button').map((button) => button.text())).toEqual(['1. Headset', '2. Face fit', '3. Setup', '4. Review'])
        await card(wrapper).find('button').trigger('click')
        expect(heading(wrapper)).toBe('Which tool did you measure with?')
        await wrapper.setProps({ measure })
        expect(heading(wrapper)).toBe('Which tool did you measure with?')
    })

    it('asks what a saved measure leaves out, from pasted text', async () => {
        const wrapper = mount(AddMeasurePage, { global: { provide: visitProvide } })

        await open(wrapper, encodeMeasureText({ ...testHmdSubmission, headset: '', face: null }))
        expect(card(wrapper).text()).toContain('TestHMD.')
        expect(heading(wrapper)).toBe('Which headset?')
    })

    it('says why a paste or a link can’t be opened', async () => {
        const wrapper = mount(AddMeasurePage, { global: { provide: visitProvide }, props: { measure: 'abc+' } })

        expect(wrapper.find('[role="alert"]').text()).toContain('The link is damaged')
        await open(wrapper, 'https://example.org/#submit?other=1')
        expect(wrapper.find('[role="alert"]').text()).toContain('(no-measure-in-link)')
        await open(wrapper, encodeMeasureText({ ...atlasSubmission, ipd: 20 }))
        expect(wrapper.find('[role="alert"]').text()).toBe("This measure can't be opened. Some of its values aren't possible in a measure. (ipd-out-of-range)")
    })

    it('opens a saved file, refusing one far too large', async () => {
        const wrapper = mount(AddMeasurePage, { global: { provide: visitProvide } })
        const input = wrapper.find('input[type="file"]')
        const choose = async (file: File | null): Promise<void> => {
            Object.defineProperty(input.element, 'files', { value: file === null ? [] : [file], configurable: true })
            await input.trigger('change')
            await flushPromises()
        }

        await choose(null)
        expect(wrapper.find('[role="alert"]').exists()).toBe(false)
        await choose(new File(['x'.repeat(maximumMeasureTextLength + 1)], 'big.json'))
        expect(wrapper.find('[role="alert"]').text()).toContain('(file-too-large)')
        const unreadable = new File(['{}'], 'broken.json')

        unreadable.text = (): Promise<string> => Promise.reject(new Error('gone'))
        await choose(unreadable)
        expect(wrapper.find('[role="alert"]').text()).toContain('(file-unreadable)')
        await choose(new File([encodeMeasureText(atlasSubmission)], 'measure.json'))
        expect(wrapper.find('[role="alert"]').exists()).toBe(false)
        expect(heading(wrapper)).toBe('Review')
    })
})
