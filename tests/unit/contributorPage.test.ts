// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import ContributorPage from '../../src/pages/ContributorPage.vue'
import { serveSite, type ServedSite } from './serveSite'
import { siteFiles } from './siteFixtures'
import { freshVisitState, type VisitState } from './visitState'

let site: ServedSite
let visit: VisitState

beforeEach(() => {
  site = serveSite(siteFiles())
  visit = freshVisitState()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function mountPage(login: string): Promise<VueWrapper> {
  const wrapper = mount(ContributorPage, { global: { provide: visit.provide }, props: { login } })
  await flushPromises()
  return wrapper
}

const rowsOf = (wrapper: VueWrapper, toolName: string): string[][] => {
  const section = wrapper.findAll('section').find((candidate) => candidate.find('h2').text() === toolName)
  if (section === undefined) throw new Error(`no ${toolName} section`)
  return section.findAll('tbody tr').map((row) => row.findAll('td').map((cell) => cell.text()))
}

describe('ContributorPage', () => {
  it('lists every measure of the person by tool, newest first, each opening its headset ticked', async () => {
    const wrapper = await mountPage('Amber-Kite')
    expect(wrapper.find('h1').text()).toBe('amber-kite')
    expect(wrapper.findAll('h2').map((heading) => heading.text())).toEqual(['FOV Atlas', 'VR Headset Picker'])
    expect(rowsOf(wrapper, 'FOV Atlas').map((cells) => [cells[0], cells.at(-3), cells.at(-2), cells.at(-1)])).toEqual([
      ['Valve Index', 'Stock', '2026-11-26', '#13'],
      ['Bigscreen Beyond 2', 'Driver tuned', '—', '#11'],
    ])
    expect(rowsOf(wrapper, 'VR Headset Picker')[0]?.at(-2)).toBe('2026-11-20')
    expect(wrapper.find('a.tool-link').text()).toBe('open in VR Headset Picker')
    expect(wrapper.findAll('thead')[1]?.text()).toContain('Width L / R')
    expect(rowsOf(wrapper, 'VR Headset Picker')[0]?.[1]).toMatch(/° \/ .*°/)
    const links = wrapper.findAll('tbody a').map((link) => link.attributes('href'))
    expect(links).toEqual([
      '#headset/valve-index/atlas/13',
      'https://github.com/pnguyen9/FOV-Atlas/issues/13',
      '#headset/bigscreen-beyond-2/atlas/11',
      'https://github.com/pnguyen9/FOV-Atlas/issues/11',
      '#headset/valve-index/vrhp/4',
      'https://github.com/pnguyen9/FOV-Atlas/issues/4',
      'https://vrheadsetpicker.com/measure-your-fov/results?results=BAeG',
    ])
    expect(wrapper.findAll('a.tool-link').map((link) => link.attributes('rel'))).toEqual(['noopener noreferrer'])
  })

  it('says so plainly for a person without measures', async () => {
    const wrapper = mount(ContributorPage, { global: { provide: visit.provide }, props: { login: 'nobody' } })
    expect(wrapper.text()).toContain('Loading the measures')
    await flushPromises()
    expect(wrapper.find('h1').text()).toBe('nobody')
    expect(wrapper.text()).toContain('No measures from this person.')
    expect(wrapper.find('table').exists()).toBe(false)
  })

  it('reports measures that fail to load', async () => {
    site.failing.add('data/submissions/atlas/valve-index/0.json')
    const wrapper = await mountPage('amber-kite')
    expect(wrapper.find('.problem').text()).toContain("couldn't be loaded")
  })

  it('shows the person the address names now, ignoring an earlier answer that arrives late', async () => {
    const wrapper = mount(ContributorPage, { global: { provide: visit.provide }, props: { login: 'amber-kite' } })
    await wrapper.setProps({ login: 'fern-moth' })
    await flushPromises()
    expect(wrapper.find('h1').text()).toBe('fern-moth')
    expect(wrapper.findAll('h2').map((heading) => heading.text())).toEqual(['FOV Atlas', 'TestHMD'])
  })
})
