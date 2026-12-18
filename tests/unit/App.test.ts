// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import App from '../../src/App.vue'
import { encodeMeasureParameter } from '../../src/lib/measureFile'
import { testHmdSubmission } from './fixtures'
import { providedFiles, serveSite, type ServedSite } from './serveSite'
import { siteFiles } from './siteFixtures'
import { buttonNamed } from './pageQueries'
import { fakeAddressBar, providedMeasureBrowser, providedMessages, providedPageBrowser } from './visitState'

/** Waits for the page to load: some pages are loaded only when first opened. */
async function settled(): Promise<void> {
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()
}

describe('App', () => {
    let scrollToTop = vi.fn()
    let addressBar = fakeAddressBar()
    let site: ServedSite

    beforeEach(() => {
        scrollToTop = vi.fn()
        addressBar = fakeAddressBar()
        site = serveSite()
    })

    /** Opens the page `hash` names, as following a link to it would. */
    async function goTo(hash: string): Promise<void> {
        addressBar.setHash(hash)
        await settled()
    }
    afterEach(() => {
        vi.restoreAllMocks()
    })

    /** Mounts the app as `main.ts` does, with the site's files served by `site`. */
    function mountApp(options: { attachTo?: HTMLElement } = {}): VueWrapper {
        const provide = {
            ...providedMessages,
            ...providedFiles(site.publishedFiles),
            ...providedMeasureBrowser(),
            ...providedPageBrowser({ scrollToTop, ...addressBar }),
        }

        return mount(App, { ...options, global: { provide } })
    }

    it('opens on the home page with the navigation', () => {
        const wrapper = mountApp()

        expect(wrapper.find('h1').text()).toContain('How much do people really see')
        expect(wrapper.findAll('nav a').map((link) => link.text())).toEqual(['Home', 'Measure', 'Compare', 'Add a measure', 'How it works'])
        expect(wrapper.find('nav a[aria-current="page"]').text()).toBe('Home')
    })

    it.each([
        ['#compare', 'Compare headsets', 'Compare'],
        ['#submit', 'Add a measure', 'Add a measure'],
        ['#measure', 'Measure my field of view', 'Measure'],
        ['#method', 'How it works', 'How it works'],
        ['#method/tools', 'How the measuring tools work', 'How it works'],
        ['#headset/htc-vive', 'HTC Vive', 'Compare'],
        ['#headset/htc-vive/wimfov/3', 'HTC Vive', 'Compare'],
        ['#contributor/lens-fox', 'lens-fox', 'Compare'],
    ])('shows %s with its navigation entry marked', async (hash, heading, current) => {
        const wrapper = mountApp({ attachTo: document.body })

        await goTo(hash)
        expect(wrapper.find('h1').text()).toBe(heading)
        expect(wrapper.find('nav a[aria-current="page"]').text()).toBe(current)
        expect(scrollToTop).toHaveBeenCalled()
        expect(document.activeElement).toBe(wrapper.find('main').element)
        wrapper.unmount()
    })

    it("keeps focus on the pressed button and the scroll when Compare's view changes", async () => {
        const wrapper = mountApp({ attachTo: document.body })

        await goTo('#compare')
        scrollToTop.mockClear()
        const radar = buttonNamed(wrapper, 'Radar', '.segmented button')

        ;(radar.element as HTMLButtonElement).focus()
        await radar.trigger('click')
        await settled()
        expect(addressBar.hash()).toBe('#compare/radar')
        expect(scrollToTop).not.toHaveBeenCalled()
        expect(document.activeElement).toBe(radar.element)
        wrapper.unmount()
    })

    it('links the credits from the footer and carries a kept measure to "Add a measure"', async () => {
        const scrollIntoView = vi.fn()

        Element.prototype.scrollIntoView = scrollIntoView
        const wrapper = mountApp()
        const footerLink = wrapper.find('footer a')

        expect(footerLink.attributes('href')).toBe('#method/credits')
        await goTo('#method/credits')
        expect(wrapper.find('#credits-heading').exists()).toBe(true)
        expect(scrollIntoView).toHaveBeenCalled()
        await goTo(`#submit?measure=${encodeMeasureParameter(testHmdSubmission)}`)
        expect(wrapper.find('.saved-card').text()).toContain('TestHMD on the Bigscreen Beyond 2.')
        expect(wrapper.find('nav a[aria-current="page"]').text()).toBe('Add a measure')
    })

    it('shows a missing page without marking any entry', async () => {
        const wrapper = mountApp()

        await goTo('#nowhere')
        expect(wrapper.find('h1').text()).toBe('Page not found')
        expect(wrapper.find('nav a[aria-current="page"]').exists()).toBe(false)
    })

    it('keeps a half-filled form while another page is open', async () => {
        const wrapper = mountApp()

        await goTo('#submit')
        await wrapper.find('input[value="testhmd"]').setValue()
        await goTo('#method')
        await goTo('#submit')
        expect((wrapper.find('input[value="testhmd"]').element as HTMLInputElement).checked).toBe(true)
    })

    it('keeps the tool and the headsets ticked on Compare while another page is open', async () => {
        site = serveSite(siteFiles())
        const wrapper = mountApp()

        await goTo('#compare')
        await buttonNamed(wrapper, 'VR Headset Picker', '.segmented button').trigger('click')
        await settled()
        await wrapper.findAll('tbody input[type="checkbox"]')[1]?.trigger('change')
        await goTo('#method')
        expect(wrapper.find('.pick-bar').exists()).toBe(false)
        await goTo('#compare')
        expect(wrapper.find('.pick-bar').text()).toContain('1 selected: Bigscreen Beyond 2')
        expect(wrapper.find<HTMLInputElement>('input[aria-label="Show Bigscreen Beyond 2 on the radar"]').element.checked).toBe(true)
    })
})
