// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { clickButton } from './pageQueries'
import ContributorPage from '../../src/pages/ContributorPage.vue'
import { serveSite, type ServedSite } from './serveSite'
import { siteFiles } from './siteFixtures'
import { freshVisitState, type VisitState } from './visitState'

let site: ServedSite
let visit: VisitState

beforeEach(() => {
  site = serveSite(siteFiles())
  visit = freshVisitState(site.publishedFiles)
})

async function mountPage(login: string): Promise<VueWrapper> {
  const wrapper = mount(ContributorPage, { global: { provide: visit.provide }, props: { login } })
  await flushPromises()
  return wrapper
}

const toolSections = (wrapper: VueWrapper) => wrapper.findAll('section[aria-labelledby]')
const toolHeadings = (wrapper: VueWrapper): string[] => toolSections(wrapper).map((section) => section.find('h2').text())

const sectionOf = (wrapper: VueWrapper, toolName: string) => {
  const section = toolSections(wrapper).find((candidate) => candidate.find('h2').text() === toolName)
  if (section === undefined) throw new Error(`no ${toolName} section`)
  return section
}

const rowsOf = (wrapper: VueWrapper, toolName: string): string[][] =>
  sectionOf(wrapper, toolName)
    .findAll('tbody tr')
    .map((row) => row.findAll('td').map((cell) => cell.text()))

const headsetsOf = (wrapper: VueWrapper, toolName: string): (string | undefined)[] => rowsOf(wrapper, toolName).map((cells) => cells[0])

describe('ContributorPage', () => {
  it('lists every measure of the person by tool, newest first, each opening its headset ticked', async () => {
    const wrapper = await mountPage('Amber-Kite')
    expect(wrapper.find('h1').text()).toBe('amber-kite')
    expect(toolHeadings(wrapper)).toEqual(['FOV Atlas', 'VR Headset Picker'])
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
    expect(toolHeadings(wrapper)).toEqual(['FOV Atlas', 'TestHMD'])
  })

  it('sorts every tool’s table by a clicked header, saying the direction to assistive technology', async () => {
    const wrapper = await mountPage('amber-kite')
    const headsetHeader = () => sectionOf(wrapper, 'FOV Atlas').findAll('th')[0]
    expect(headsetHeader()?.attributes('aria-sort')).toBeUndefined()
    await clickButton(wrapper, 'Headset')
    expect(headsetsOf(wrapper, 'FOV Atlas')).toEqual(['Bigscreen Beyond 2', 'Valve Index'])
    expect(headsetHeader()?.attributes('aria-sort')).toBe('ascending')
    expect(headsetHeader()?.text()).toBe('Headset ▴')
    expect(sectionOf(wrapper, 'VR Headset Picker').findAll('th')[0]?.attributes('aria-sort')).toBe('ascending')
    await clickButton(wrapper, 'Headset ▴')
    expect(headsetsOf(wrapper, 'FOV Atlas')).toEqual(['Valve Index', 'Bigscreen Beyond 2'])
    expect(visit.contributorState.sort).toEqual({ column: 'headset', descending: true })
    expect(visit.compareState.measureSort).toEqual({ column: null, descending: false })
  })

  it('filters with the page’s own choices, counting per tool and saying when a tool’s table is empty', async () => {
    const wrapper = await mountPage('amber-kite')
    expect(wrapper.find('.match-count').exists()).toBe(false)
    await clickButton(wrapper, 'Driver tuned', '.chip')
    expect(headsetsOf(wrapper, 'FOV Atlas')).toEqual(['Bigscreen Beyond 2'])
    expect(sectionOf(wrapper, 'FOV Atlas').find('.match-count').text()).toBe('1 of 2 FOV Atlas measures match')
    expect(sectionOf(wrapper, 'VR Headset Picker').find('table').exists()).toBe(false)
    expect(sectionOf(wrapper, 'VR Headset Picker').text()).toContain('No measure with this tool matches the filters.')
    expect(visit.contributorState.filters.tuning).toEqual(['tuned'])
    expect(visit.compareState.filters.tuning).toEqual([])
  })

  it('says so once when the filters hide every measure, and shows them all again on reset', async () => {
    const wrapper = await mountPage('amber-kite')
    await clickButton(wrapper, 'Physically modded', '.chip')
    expect(wrapper.find('.empty').text()).toBe("None of this person's measures match the filters.")
    expect(toolSections(wrapper)).toEqual([])
    await clickButton(wrapper, 'Reset to “Any”')
    expect(toolHeadings(wrapper)).toEqual(['FOV Atlas', 'VR Headset Picker'])
    expect(visit.contributorState.filters.tuning).toEqual([])
  })
})
