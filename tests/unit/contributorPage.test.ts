// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { clickButton } from './pageQueries'
import ContributorPage from '../../src/pages/ContributorPage.vue'
import type { Page } from '../../src/lib/storeSchema'
import { serializePage } from '../../src/lib/storeSerialization'
import type { Submission } from '../../src/lib/submission'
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
        .findAll('tbody tr:not(.details-row)')
        .map((row) => row.findAll('td').map((cell) => cell.text()))

/** Changes the measure of `issue` in the served page at `path`. */
function changeSubmission(path: string, issue: number, change: Partial<Submission>): void {
    const page = JSON.parse(site.files.get(path) ?? '') as Page
    const entry = page.entries[String(issue)]

    if (entry === undefined) throw new Error(`no issue ${String(issue)} in ${path}`)
    const changedEntry = { ...entry, submission: { ...entry.submission, ...change } }

    site.files.set(path, serializePage({ ...page, entries: { ...page.entries, [String(issue)]: changedEntry } }))
}

const headsetsOf = (wrapper: VueWrapper, toolName: string): (string | undefined)[] => rowsOf(wrapper, toolName).map((cells) => cells[0])

describe('ContributorPage', () => {
    it('lists every measure of the person by tool, newest first, each opening its headset ticked', async () => {
        const wrapper = await mountPage('Amber-Kite')

        expect(wrapper.find('h1').text()).toBe('amber-kite')
        expect(toolHeadings(wrapper)).toEqual(['FOV Atlas', 'VR Headset Picker'])
        expect(rowsOf(wrapper, 'FOV Atlas').map((cells) => [cells[0], cells[3], cells.at(-2), cells.at(-1)])).toEqual([
            ['Valve Index', 'Stock', '2026-11-26', '#13'],
            ['Bigscreen Beyond 2', 'Driver tuned', '—', '#11'],
        ])
        expect(rowsOf(wrapper, 'VR Headset Picker')[0]?.at(-2)).toBe('2026-11-20')
        expect(wrapper.find('a.tool-link').text()).toBe('open in VR Headset Picker')
        expect(wrapper.findAll('thead')[1]?.text()).toContain('Width L / R')
        expect(rowsOf(wrapper, 'VR Headset Picker')[0]?.[7]).toMatch(/°.*\/.*°/)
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

    it('shows each attribute the filters choose by, worded and hinted as a headset page’s list does', async () => {
        const wrapper = await mountPage('amber-kite')
        const headers = sectionOf(wrapper, 'FOV Atlas').findAll('th').map((header) => header.text())

        expect(headers.slice(0, 7)).toEqual(['Headset', 'Eyes vs brow', 'Nose bridge', 'Tuning', 'Gaze', 'Background', 'IPD'])
        expect(headers.slice(-3)).toEqual(['Rendered', 'Sent', 'Issue'])
        expect(rowsOf(wrapper, 'FOV Atlas')[1]?.slice(1, 7)).toEqual(['Almost flush', 'In between', 'Driver tuned', 'Stared ahead', 'Black', '65 mm'])
        expect(sectionOf(wrapper, 'FOV Atlas').find('tbody td[title]').attributes('title')).toBe('Eyes and brow are almost level')
        expect(rowsOf(wrapper, 'FOV Atlas')[1]?.at(-3)).toBe('Read while measuringcorner mask detected')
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

    describe('a row’s details', () => {
        const infoButton = (wrapper: VueWrapper, issue: number) => wrapper.get(`button[aria-controls="measure-details-${String(issue)}"]`)
        const detailsRow = (wrapper: VueWrapper, issue: number) => wrapper.get(`#measure-details-${String(issue)}`)

        it('has a labelled info button per row with details, closed at first', async () => {
            const wrapper = await mountPage('amber-kite')

            expect(wrapper.findAll('button.info-button').map((button) => button.attributes('aria-label'))).toEqual([
                'Details of the Valve Index measure in issue 13',
                'Details of the Bigscreen Beyond 2 measure in issue 11',
                'Details of the Valve Index measure in issue 4',
            ])
            expect(infoButton(wrapper, 11).attributes('aria-expanded')).toBe('false')
            expect(detailsRow(wrapper, 11).attributes('hidden')).toBeDefined()
        })

        it('opens on a click, showing the measurer’s own text, and closes on a second click', async () => {
            const wrapper = await mountPage('amber-kite')

            await infoButton(wrapper, 11).trigger('click')
            expect(infoButton(wrapper, 11).attributes('aria-expanded')).toBe('true')
            expect(detailsRow(wrapper, 11).attributes('hidden')).toBeUndefined()
            expect(detailsRow(wrapper, 11).findAll('dt').map((term) => term.text())).toEqual(['Tuning details', 'Facial interface and cushion'])
            expect(detailsRow(wrapper, 11).findAll('dd').map((text) => text.text())).toEqual(['Wide mode', 'Studioform 3 mm cushion'])
            expect(detailsRow(wrapper, 11).find('td').attributes('colspan')).toBe(String(sectionOf(wrapper, 'FOV Atlas').findAll('th').length))
            expect(detailsRow(wrapper, 13).attributes('hidden')).toBeDefined()
            await infoButton(wrapper, 11).trigger('click')
            expect(infoButton(wrapper, 11).attributes('aria-expanded')).toBe('false')
        })

        it('closes on Escape from the keyboard, leaving the focus on its button', async () => {
            const wrapper = mount(ContributorPage, { global: { provide: visit.provide }, props: { login: 'amber-kite' }, attachTo: document.body })

            await flushPromises()
            const button = infoButton(wrapper, 13)

            ;(button.element as HTMLButtonElement).focus()
            await button.trigger('click')
            expect(detailsRow(wrapper, 13).attributes('hidden')).toBeUndefined()
            await button.trigger('keydown', { key: 'Escape' })
            expect(button.attributes('aria-expanded')).toBe('false')
            expect(detailsRow(wrapper, 13).attributes('hidden')).toBeDefined()
            expect(document.activeElement).toBe(button.element)
            wrapper.unmount()
        })

        it('shows while a mouse points at its button, and on a tap alone on a touch screen', async () => {
            const wrapper = await mountPage('amber-kite')

            await infoButton(wrapper, 4).trigger('pointerenter', { pointerType: 'mouse' })
            expect(detailsRow(wrapper, 4).attributes('hidden')).toBeUndefined()
            await infoButton(wrapper, 4).trigger('pointerleave', { pointerType: 'mouse' })
            expect(detailsRow(wrapper, 4).attributes('hidden')).toBeDefined()
            await infoButton(wrapper, 4).trigger('pointerenter', { pointerType: 'touch' })
            expect(detailsRow(wrapper, 4).attributes('hidden')).toBeDefined()
            await infoButton(wrapper, 4).trigger('click')
            await infoButton(wrapper, 4).trigger('pointerleave', { pointerType: 'touch' })
            expect(detailsRow(wrapper, 4).attributes('hidden')).toBeUndefined()
        })

        it('shows a sender’s markup as text, and no button for a measure without details', async () => {
            const markup = '<img src=x onerror="alert(1)">'

            changeSubmission('data/submissions/vrhp/valve-index/0.json', 4, { facialInterface: '', note: '' })
            changeSubmission('data/submissions/atlas/valve-index/0.json', 13, { note: markup })
            const wrapper = await mountPage('amber-kite')

            expect(wrapper.find('button[aria-controls="measure-details-4"]').exists()).toBe(false)
            expect(wrapper.find('#measure-details-4').exists()).toBe(false)
            await infoButton(wrapper, 13).trigger('click')
            expect(detailsRow(wrapper, 13).findAll('dd').at(-1)?.text()).toBe(markup)
            expect(detailsRow(wrapper, 13).find('img').exists()).toBe(false)
        })
    })
})
