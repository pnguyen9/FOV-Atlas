// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import App from '../../src/App.vue'
import { encodeMeasureParameter } from '../../src/lib/measureFile'
import { testHmdSubmission } from './fixtures'
import { serveSite } from './serveSite'
import { siteFiles } from './siteFixtures'

/** Waits for the page to load: some pages are loaded only when first opened. */
async function settled(): Promise<void> {
  await flushPromises()
  await vi.dynamicImportSettled()
  await flushPromises()
}

async function goTo(hash: string): Promise<void> {
  window.location.hash = hash
  window.dispatchEvent(new HashChangeEvent('hashchange'))
  await settled()
}

describe('App', () => {
  let scrollTo = vi.fn()
  beforeEach(() => {
    window.location.hash = ''
    scrollTo = vi.fn()
    vi.stubGlobal('scrollTo', scrollTo)
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: false, status: 404, text: () => Promise.resolve('') }))
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('opens on the home page with the navigation', () => {
    const wrapper = mount(App)
    expect(wrapper.find('h1').text()).toContain('How much do people really see')
    expect(wrapper.findAll('nav a').map((link) => link.text())).toEqual(['Home', 'Measure', 'Compare', 'Add a measure', 'How it works'])
    expect(wrapper.find('nav a[aria-current="page"]').text()).toBe('Home')
  })

  it.each([
    ['#compare', 'Compare headsets', 'Compare'],
    ['#submit', 'Add a measure', 'Add a measure'],
    ['#measure', 'Measure my field of view', 'Measure'],
    ['#method', 'How it works', 'How it works'],
    ['#headset/htc-vive', 'HTC Vive', 'Compare'],
    ['#headset/htc-vive/wimfov/3', 'HTC Vive', 'Compare'],
    ['#contributor/lens-fox', 'lens-fox', 'Compare'],
  ])('shows %s with its navigation entry marked', async (hash, heading, current) => {
    const wrapper = mount(App, { attachTo: document.body })
    await goTo(hash)
    expect(wrapper.find('h1').text()).toBe(heading)
    expect(wrapper.find('nav a[aria-current="page"]').text()).toBe(current)
    expect(scrollTo).toHaveBeenCalledWith(0, 0)
    expect(document.activeElement).toBe(wrapper.find('main').element)
    wrapper.unmount()
  })

  it('links the credits from the footer and carries a kept measure to "Add a measure"', async () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    const wrapper = mount(App)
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
    const wrapper = mount(App)
    await goTo('#nowhere')
    expect(wrapper.find('h1').text()).toBe('Page not found')
    expect(wrapper.find('nav a[aria-current="page"]').exists()).toBe(false)
  })

  it('keeps a half-filled form while another page is open', async () => {
    const wrapper = mount(App)
    await goTo('#submit')
    await wrapper.find('input[value="testhmd"]').setValue()
    await goTo('#method')
    await goTo('#submit')
    expect((wrapper.find('input[value="testhmd"]').element as HTMLInputElement).checked).toBe(true)
  })

  it('keeps the tool and the headsets ticked on Compare while another page is open', async () => {
    serveSite(siteFiles())
    const wrapper = mount(App)
    await goTo('#compare')
    const vrhpButton = wrapper.findAll('.segmented button').find((button) => button.text() === 'VR Headset Picker')
    await vrhpButton?.trigger('click')
    await settled()
    await wrapper.findAll('tbody input[type="checkbox"]')[1]?.trigger('change')
    await goTo('#method')
    expect(wrapper.find('.pick-bar').exists()).toBe(false)
    await goTo('#compare')
    expect(wrapper.find('.pick-bar').text()).toContain('1 selected: Bigscreen Beyond 2')
    expect(wrapper.find<HTMLInputElement>('input[aria-label="Show Bigscreen Beyond 2 on the radar"]').element.checked).toBe(true)
  })
})
