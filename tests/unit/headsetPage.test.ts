// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import HeadsetPage from '../../src/pages/HeadsetPage.vue'
import { serveSite, type ServedSite } from './serveSite'
import { siteFiles, vrhpBeyond } from './siteFixtures'
import { clickButton, findButton } from './pageQueries'
import { freshVisitState, providedPageBrowser, type VisitState } from './visitState'

let site: ServedSite
let visit: VisitState
/** The visit and a page browser, for `mount`'s `global.provide`. */
let pageProvide: Record<symbol, unknown>

beforeEach(() => {
    site = serveSite(siteFiles())
    visit = freshVisitState(site.publishedFiles)
    pageProvide = { ...visit.provide, ...providedPageBrowser() }
})

async function mountPage(headset: string): Promise<VueWrapper> {
    const wrapper = mount(HeadsetPage, { global: { provide: pageProvide }, props: { headset } })

    await flushPromises()
    return wrapper
}

const authors = (wrapper: VueWrapper): string[] =>
    wrapper.findAll('tbody tr').flatMap((row) => {
        const link = row.find('a[title^="Every measure sent by"]')

        return link.exists() ? [link.text()] : []
    })

const legend = (wrapper: VueWrapper): string[] => wrapper.findAll('.legend li').map((item) => item.text())

describe('HeadsetPage', () => {
    it('says when no headset has this address', async () => {
        const wrapper = await mountPage('nothing-here')

        expect(wrapper.find('h1').text()).toBe('Unknown headset')
        expect(wrapper.text()).toContain('No headset in the list has this address.')
    })

    it('says when nothing is published for the headset, still showing the model', async () => {
        const wrapper = mount(HeadsetPage, { global: { provide: pageProvide }, props: { headset: 'htc-vive-pro' } })

        expect(wrapper.text()).toContain('Loading the measures')
        await flushPromises()
        expect(wrapper.find('p.note').text()).toBe('No measures of this headset are published yet. Add the first one.')
        expect(wrapper.find('p.note a').text()).toBe('Add the first one')
        expect(wrapper.text()).toContain('About this model')
    })

    it('reports an index it cannot use', async () => {
        site.files.set('data/index.json', '[]')
        const wrapper = await mountPage('valve-index')

        expect(wrapper.find('.problem').text()).toContain("couldn't be loaded")
    })

    it('offers the model’s tools, and lists FOV Atlas measures with what was read while measuring', async () => {
        const wrapper = await mountPage('bigscreen-beyond-2')

        expect(wrapper.findAll('.segmented')[0]?.findAll('button').map((button) => button.text())).toEqual([
            'FOV Atlas',
            'VR Headset Picker',
            'WIMFOV',
        ])
        await clickButton(wrapper, 'FOV Atlas')
        expect(wrapper.find('.segmented button.on').text()).toBe('FOV Atlas')
        expect(authors(wrapper)).toEqual(['amber-kite', 'quiet-owl', 'delta-pilot'])
        expect(wrapper.text()).toContain('Read while measuring')
        expect(wrapper.text()).toContain('corner mask detected')
    })

    it('shows the figures, then older measures page by page, newest first', async () => {
        const wrapper = await mountPage('bigscreen-beyond-2')

        await clickButton(wrapper, 'VR Headset Picker')
        expect(wrapper.findAll('.kpi-label').map((label) => label.text())).toEqual([
            'Highest width L / R',
            'Width gap L / R',
            'Highest height L / R',
            'Height gap L / R',
            'Measures (filtered / all)',
        ])
        expect(wrapper.findAll('.kpi-value').map((value) => value.text().replace(/\s+/g, ' '))).toEqual([
            '97.0° / 95.8°',
            '0.0° / 0.9°',
            '96.9° / 96.7°',
            '0.0° / 0.0°',
            '3 / 3',
        ])
        expect(wrapper.text()).toContain('VR Headset Picker figures')
        const directions = wrapper.findAll('tbody th').map((header) => header.text())

        expect(directions).toEqual([
            'Width, left eye',
            'Width, right eye',
            'Height, left eye',
            'Height, right eye',
            'Rendered horizontal',
            'Rendered overlap',
            'Rendered width, left eye',
            'Rendered width, right eye',
            'Rendered height, left eye',
            'Rendered height, right eye',
            'up',
            'left',
            'down-left',
            'down',
            'right',
            'up-right',
        ])
        expect(wrapper.find('[aria-labelledby="figures-heading"]').text()).not.toContain('Horizontal')
        expect(authors(wrapper)).toEqual(['nova-wren', 'quiet-owl', 'lens-fox'])
        expect(wrapper.find('a[title="GitHub issue #5"]').attributes('href')).toBe('https://github.com/pnguyen9/FOV-Atlas/issues/5')
        expect(wrapper.find('.load-older').exists()).toBe(false)
        expect(wrapper.text()).toContain('From the tool’s link')
        expect(wrapper.text()).toContain('Physically modded')
    })

    it('loads older measures page by page when the highest needs none of them', async () => {
        visit.compareState.tool = 'vrhp'
        visit.compareState.filters.gaze = ['free']
        visit.compareState.filters.eyeDepth = ['almost-flush']
        const wrapper = await mountPage('bigscreen-beyond-2')

        expect(authors(wrapper)).toEqual([])
        expect(wrapper.findAll('.curve')).toHaveLength(0)
        visit.compareState.filters.gaze = []
        visit.compareState.filters.eyeDepth = []
        await flushPromises()
        expect(authors(wrapper)).toEqual(['nova-wren'])
        await clickButton(wrapper, 'Show older measures')
        expect(authors(wrapper)).toEqual(['nova-wren', 'quiet-owl', 'lens-fox'])
        expect(wrapper.find('.load-older').exists()).toBe(false)
    })

    it('filters the figures and the list alike', async () => {
        visit.compareState.tool = 'vrhp'
        const wrapper = await mountPage('bigscreen-beyond-2')

        await clickButton(wrapper, 'Deep-set')
        expect(authors(wrapper)).toEqual(['quiet-owl'])
        expect(wrapper.find('.match-count').text()).toContain('1 of 3')
        await clickButton(wrapper, 'Stared ahead')
        expect(wrapper.text()).toContain('No measure matches the filters.')
        expect(wrapper.text()).toContain('No loaded measure matches the filters.')
        expect(wrapper.findAll('.curve')).toHaveLength(0)
        expect(wrapper.find('.radar-panel .empty').text()).toContain('no measure matches the filters')
    })

    it('opens with the highest ticked, and the Highest button ticks it alone again', async () => {
        visit.compareState.tool = 'vrhp'
        const wrapper = await mountPage('bigscreen-beyond-2')

        expect(legend(wrapper)).toEqual(['lens-fox · issue #3'])
        expect(wrapper.findAll('tbody tr.clickable input').map((input) => (input.element as HTMLInputElement).checked)).toEqual([false, false, true])
        expect(wrapper.find<HTMLInputElement>('input[aria-label="Show the measure sent by lens-fox in issue 3 on the radar"]').element.checked).toBe(true)
        expect(wrapper.text()).toContain('Ticks only the widest measure, judged by the width of one eye.')
        await wrapper.findAll('tbody tr.clickable')[0]?.trigger('click')
        await wrapper.findAll('tbody tr.clickable')[2]?.trigger('click')
        expect(legend(wrapper)).toEqual(['nova-wren · issue #12'])
        await clickButton(wrapper, 'Highest')
        expect(legend(wrapper)).toEqual(['lens-fox · issue #3'])
        await clickButton(wrapper, 'Deep-set')
        expect(legend(wrapper)).toEqual([])
        await clickButton(wrapper, 'Highest')
        expect(legend(wrapper)).toEqual(['quiet-owl · issue #5'])
        await clickButton(wrapper, 'Stared ahead')
        expect(findButton(wrapper, 'Highest')?.attributes('disabled')).toBeDefined()
    })

    it('opens on the measure a link names', async () => {
        const wrapper = mount(HeadsetPage, { global: { provide: pageProvide }, props: { headset: 'bigscreen-beyond-2', measure: { tool: 'vrhp', issue: 5 } } })

        await flushPromises()
        expect(legend(wrapper)).toEqual(['quiet-owl · issue #5'])
    })

    it('ticks the highest when the measure a link names is not published', async () => {
        const wrapper = mount(HeadsetPage, { global: { provide: pageProvide }, props: { headset: 'bigscreen-beyond-2', measure: { tool: 'vrhp', issue: 99 } } })

        await flushPromises()
        expect(legend(wrapper)).toEqual(['lens-fox · issue #3'])
    })

    it('links each name to everything the person sent, the number to the issue, and the measure to its tool', async () => {
        visit.compareState.tool = 'vrhp'
        const wrapper = await mountPage('bigscreen-beyond-2')
        const cells = wrapper.findAll('tbody tr.clickable').map((row) => row.findAll('td')[1])

        expect(cells[0]?.findAll('a').map((link) => [link.text(), link.attributes('href')])).toEqual([
            ['nova-wren', '#contributor/nova-wren'],
            ['#12', 'https://github.com/pnguyen9/FOV-Atlas/issues/12'],
            ['open in VR Headset Picker', 'https://vrheadsetpicker.com/measure-your-fov/results?results=BAeG'],
        ])
        expect(cells[0]?.findAll('.sent-details > *').map((part) => part.text())).toEqual(['2026-11-24', 'open in VR Headset Picker'])
        expect(cells[0]?.find('.sent-details a').attributes('rel')).toBe('noopener noreferrer')
        expect(cells[1]?.find('.sent-details').text()).toBe('open in VR Headset Picker')
    })

    it('shows neither date nor tool link when the data has none', async () => {
        visit.compareState.tool = 'wimfov'
        const wrapper = await mountPage('bigscreen-beyond-2')

        expect(wrapper.findAll('tbody tr.clickable')[0]?.find('.sent-details').exists()).toBe(false)
    })

    it('says what to do when nothing is ticked', async () => {
        visit.compareState.tool = 'vrhp'
        const wrapper = await mountPage('bigscreen-beyond-2')

        await wrapper.findAll('tbody tr.clickable')[2]?.trigger('click')
        expect(wrapper.find('.radar-panel .empty').text()).toBe('Nothing to draw: tick measures in the list below, or show the mean.')
    })

    it('adds everyone’s mean in its own colour when asked', async () => {
        visit.compareState.tool = 'vrhp'
        const wrapper = await mountPage('bigscreen-beyond-2')

        await wrapper.find('input.show-mean').setValue(true)
        expect(legend(wrapper)).toEqual(['Everyone · mean (n=3)', 'lens-fox · issue #3'])
        expect(wrapper.findAll('.curve.mean.series-1')).toHaveLength(1)
        expect(wrapper.findAll('.curve.series-2:not(.mean)')).toHaveLength(1)
        expect(wrapper.find('.rendered-notes').text()).toContain('Everyone: model average over 2 FOV Atlas measures')
        await wrapper.findAll('tbody tr.clickable')[2]?.trigger('click')
        expect(legend(wrapper)).toEqual(['Everyone · mean (n=3)'])
    })

    it('puts ticked measures on the radar, each with its own colour', async () => {
        visit.compareState.tool = 'vrhp'
        const wrapper = await mountPage('bigscreen-beyond-2')

        await wrapper.findAll('tbody tr.clickable')[2]?.trigger('click')
        await wrapper.findAll('tbody tr.clickable')[0]?.trigger('click')
        await wrapper.findAll('tbody tr.clickable')[1]?.trigger('click')
        await wrapper.findAll('tbody tr.clickable input')[2]?.trigger('change')
        expect(legend(wrapper)).toEqual(['nova-wren · issue #12', 'quiet-owl · issue #5', 'lens-fox · issue #3'])
        expect(wrapper.findAll('.curve').map((curve) => curve.classes().find((name) => name.startsWith('series-')))).toEqual([
            'series-2',
            'series-3',
            'series-4',
        ])
        expect(wrapper.find('.rendered-notes').text()).not.toContain('Everyone')
        expect(wrapper.find('.rendered-notes').text()).toContain('lens-fox #3: the link gives only totals, no outline')
        expect(wrapper.findAll('.shape-figures li').map((line) => line.classes())).toEqual([['series-2'], ['series-3'], ['series-4']])
        expect(wrapper.find('.shape-figures').text()).toContain('Width L / R')
        await clickButton(wrapper, 'What you see')
        expect(wrapper.text()).toContain('through the measure nova-wren sent in issue #12')
        expect(wrapper.text()).toContain('(what either eye sees), with your eyes fixed on the centre:')
        await clickButton(wrapper, 'quiet-owl #5', '.radar-panel button')
        expect(wrapper.text()).toContain('(what either eye sees), looking around toward each edge:')
        await clickButton(wrapper, 'lens-fox #3', '.radar-panel button')
        expect(wrapper.text()).toContain('the measure lens-fox sent in issue #3')
        await wrapper.findAll('tbody tr.clickable')[1]?.trigger('click')
        expect(wrapper.findAll('.curve')).toHaveLength(2)
    })

    it('takes a ticked measure off the radar when the filters hide it', async () => {
        visit.compareState.tool = 'vrhp'
        const wrapper = await mountPage('bigscreen-beyond-2')

        await wrapper.findAll('tbody tr.clickable')[1]?.trigger('click')
        expect(wrapper.findAll('.curve')).toHaveLength(2)
        await clickButton(wrapper, 'Almost flush')
        expect(authors(wrapper)).toEqual(['nova-wren', 'lens-fox'])
        expect(wrapper.findAll('.curve')).toHaveLength(1)
        await clickButton(wrapper, 'Any')
        expect(wrapper.findAll('.curve')).toHaveLength(1)
    })

    it('says it is loading until the figures arrive', async () => {
        visit.compareState.tool = 'vrhp'
        const wrapper = await mountPage('bigscreen-beyond-2')

        await wrapper.findAll('.segmented button').find((button) => button.text() === 'WIMFOV')?.trigger('click')
        expect(wrapper.text()).toContain('Loading the WIMFOV measures…')
        expect(wrapper.find('.radar-panel').exists()).toBe(false)
        await flushPromises()
        expect(wrapper.find('.radar-panel').exists()).toBe(true)
    })

    it('stops ticking when every colour is taken', async () => {
        visit.compareState.tool = 'vrhp'
        const wrapper = await mountPage('bigscreen-beyond-2')
        const rows = wrapper.findAll('tbody tr.clickable')

        await rows[2]?.trigger('click')

        for (let round = 0; round < 3; round += 1) {
            for (const row of rows) await row.trigger('click')

            for (const row of rows) await row.trigger('click')
        }

        for (const row of rows) await row.trigger('click')
        expect(wrapper.findAll('.curve')).toHaveLength(3)
    })

    it('lists the visitor’s own measures first, as "you", to tick, draw dashed and remove', async () => {
        visit.compareState.tool = 'vrhp'
        visit.localMeasures.addLocalMeasure(vrhpBeyond)
        const wrapper = await mountPage('bigscreen-beyond-2')
        const first = wrapper.find('.measures-table tbody tr')

        expect(first.find('td.text-cell').text()).toContain('youcompare only')
        expect(first.find('input').attributes('aria-label')).toBe('Show your measure on the radar')
        await first.trigger('click')
        expect(wrapper.find('.legend').text()).toContain('you · compare only')
        expect(wrapper.find('.curve.dashed').exists()).toBe(true)
        await clickButton(wrapper, 'What you see')
        await wrapper.findAll('.radar-panel button').find((button) => button.text() === 'you')?.trigger('click')
        expect(wrapper.text()).toContain('through your measure (what either eye sees)')
        await clickButton(wrapper, 'Shape')
        await clickButton(wrapper, 'Remove')
        expect(wrapper.find('.measures-table').text()).not.toContain('compare only')
        expect(wrapper.find('.legend').text()).not.toContain('you')
    })

    it('says when figures or pages fail to load, and retries a page', async () => {
        visit.compareState.tool = 'vrhp'
        site.failing.add('data/aggregates/vrhp/bigscreen-beyond-2.json')
        site.failing.add('data/submissions/vrhp/bigscreen-beyond-2/1.json')
        const wrapper = await mountPage('bigscreen-beyond-2')

        expect(wrapper.text()).toContain("The VR Headset Picker figures couldn't be loaded.")
        expect(wrapper.text()).toContain("Some measures couldn't be loaded.")
        site.failing.clear()
        await clickButton(wrapper, 'Try again')
        expect(authors(wrapper)).toEqual(['nova-wren'])
    })

    it('outlines a ticked FOV Atlas measure by what its own headset reported', async () => {
        visit.compareState.tool = 'atlas'
        visit.compareState.radar.showMean = true
        const wrapper = await mountPage('bigscreen-beyond-2')

        expect(wrapper.findAll('.kpi-value').map((value) => value.text().replace(/\s+/g, ' '))).toEqual([
            '35.8 %',
            '106.0°',
            '106.0°',
            '120.0°',
            '4.0°',
            '3 / 3',
        ])
        expect(wrapper.findAll('.rendered path')).toHaveLength(4)
        expect(wrapper.find('.rendered-notes').text()).toContain('Everyone: model average over 2 FOV Atlas measures')
        expect(wrapper.find('.rendered-notes').text()).toContain('amber-kite #11: read from the headset while measuring')
        await wrapper.findAll('tbody tr.clickable')[0]?.trigger('click')
        expect(wrapper.findAll('.rendered path')).toHaveLength(2)
        expect(wrapper.find('.rendered-notes').text()).not.toContain('amber-kite')
        expect(wrapper.findAll('thead th').map((header) => header.text())).toContain('Gap')
    })

    it('lists the model by brand and name only', async () => {
        visit.compareState.tool = 'vrhp'
        const wrapper = await mountPage('valve-index')
        const catalog = wrapper.find('[aria-labelledby="catalog-heading"]')

        expect(catalog.find('h2').text()).toBe('About this model')
        expect(catalog.find('dl').text()).toBe('BrandValveModelValve Index')
        expect(wrapper.text()).toContain('Not recorded')
        expect(wrapper.findAll('a').some((link) => link.attributes('href')?.includes('hmdgdb') === true)).toBe(false)
    })

    it('shows the model’s averaged rendered field of view, mean ± spread and count per value', async () => {
        const wrapper = await mountPage('bigscreen-beyond-2')
        const section = wrapper.find('.rendered-average')

        expect(section.text()).toContain('averaged over 2 FOV Atlas measures without driver tuning')
        const rows = section.findAll('tbody tr').map((row) => row.findAll('td').map((cell) => cell.text()))

        expect(rows[0]).toEqual(['Width, left eye', '97.0° ± 0.0°', '2', '97.0°'])
        expect(rows[4]).toEqual(['Horizontal, both eyes', '110.4° ± 0.4°', '2', '110.0° to 110.8°'])
        expect(rows).toHaveLength(15)
        expect(section.find('.unit-warning').exists()).toBe(false)
    })

    it('warns when units of the model differ by more than a little', async () => {
        const wrapper = await mountPage('valve-index')

        expect(wrapper.find('.rendered-average .unit-warning').text())
            .toBe("Headsets of this model differ by up to 10.0°: they don't all draw the same picture.")
    })

    it('says in plain words when the model has no average, or it fails to load', async () => {
        visit.compareState.radar.showMean = true
        const wrapper = await mountPage('htc-vive-pro')

        expect(wrapper.find('.rendered-average').text()).toContain('No average yet: it needs a FOV Atlas measure of this model without driver tuning')
        site.failing.add('data/rendered/valve-index.json')
        await wrapper.setProps({ headset: 'valve-index' })
        expect(wrapper.find('.rendered-average').text()).toContain('Loading…')
        await flushPromises()
        expect(wrapper.find('.rendered-average .problem').text()).toContain("couldn't be loaded")
        expect(wrapper.find('.rendered-notes').text()).toContain("Everyone: the model's average rendered field of view couldn't be loaded")
    })

    it('shows no averaged rendered field of view on the WIMFOV tab', async () => {
        visit.compareState.tool = 'wimfov'
        const wrapper = await mountPage('bigscreen-beyond-2')

        expect(wrapper.find('.segmented button.on').text()).toBe('WIMFOV')
        expect(wrapper.find('.rendered-average').exists()).toBe(false)
        await clickButton(wrapper, 'FOV Atlas')
        expect(wrapper.find('.rendered-average').exists()).toBe(true)
    })

    it('leads TestHMD figures with the model’s averaged rendered horizontal', async () => {
        visit.compareState.radar.showMean = true
        const wrapper = await mountPage('meta-quest-2')

        expect(wrapper.findAll('.kpi-label').map((label) => label.text())).toContain('Rendered horizontal (model average)')
        expect(wrapper.findAll('.kpi-value').at(3)?.text()).toBe('—')
        expect(wrapper.find('.rendered-notes').text()).toContain('Everyone: no average yet: it needs a FOV Atlas measure without driver tuning')
    })
    it('sorts the measures by the header clicked, turning around on a second click', async () => {
        visit.compareState.tool = 'vrhp'
        const wrapper = await mountPage('bigscreen-beyond-2')

        expect(authors(wrapper)).toEqual(['nova-wren', 'quiet-owl', 'lens-fox'])
        await clickButton(wrapper, 'Sent by')
        expect(authors(wrapper)).toEqual(['lens-fox', 'nova-wren', 'quiet-owl'])
        expect(wrapper.find('th[aria-sort="ascending"]').text()).toBe('Sent by ▴')
        await clickButton(wrapper, 'Sent by ▴')
        expect(authors(wrapper)).toEqual(['quiet-owl', 'nova-wren', 'lens-fox'])
        await clickButton(wrapper, 'Width L / R')
        expect(wrapper.find('th[aria-sort="descending"]').text()).toBe('Width L / R ▾')
        const widths = (): number[] =>
            wrapper.findAll('.measures-table tbody tr').map((row) => {
                const [left = 0, right = 0] = (row.findAll('td').at(7)?.text().match(/[\d.]+/g) ?? []).map(Number)

                return (left + right) / 2
            })

        expect(widths()).toEqual([...widths()].sort((first, second) => second - first))
        await clickButton(wrapper, 'Width L / R ▾')
        expect(widths()).toEqual([...widths()].sort((first, second) => first - second))
        await clickButton(wrapper, 'WIMFOV', '.segmented button')
        expect(wrapper.find('.measures-table th[aria-sort]').exists()).toBe(false)
    })

    it('ticks every measure from the header box, and unticks them all', async () => {
        visit.compareState.tool = 'vrhp'
        const wrapper = await mountPage('bigscreen-beyond-2')
        const tickAll = () => wrapper.find<HTMLInputElement>('.measures-table thead input')

        expect(tickAll().element.indeterminate).toBe(true)
        expect(tickAll().attributes('aria-label')).toBe('Take every measure off the radar')
        await tickAll().trigger('change')
        expect(wrapper.findAll('.curve')).toHaveLength(0)
        expect(tickAll().element.indeterminate).toBe(false)
        expect(tickAll().element.checked).toBe(false)
        await clickButton(wrapper, 'Sent by')
        await tickAll().trigger('change')
        expect(legend(wrapper)).toEqual(['lens-fox · issue #3', 'nova-wren · issue #12', 'quiet-owl · issue #5'])
        expect(tickAll().element.checked).toBe(true)
        await tickAll().trigger('change')
        expect(legend(wrapper)).toEqual([])
    })

    it('ticks from the top of the list until every colour is taken', async () => {
        visit.compareState.tool = 'vrhp'

        for (let added = 0; added < 6; added += 1) visit.localMeasures.addLocalMeasure(vrhpBeyond)
        const wrapper = await mountPage('bigscreen-beyond-2')
        const tickAll = () => wrapper.find<HTMLInputElement>('.measures-table thead input')

        await tickAll().trigger('change')
        await tickAll().trigger('change')
        expect(wrapper.findAll('.curve')).toHaveLength(7)
        expect(legend(wrapper)).not.toContain('lens-fox · issue #3')
        expect(tickAll().element.indeterminate).toBe(true)
        await tickAll().trigger('change')
        expect(tickAll().attributes('disabled')).toBeUndefined()
        expect(wrapper.findAll('.curve')).toHaveLength(0)
    })

    it('draws the line pointed at in the legend bolder and fades the others', async () => {
        visit.compareState.tool = 'atlas'
        visit.compareState.radar.showMean = true
        const wrapper = await mountPage('bigscreen-beyond-2')
        const items = wrapper.findAll('.legend li')

        await items[1]?.trigger('pointerenter')
        expect(wrapper.findAll('.curve').map((curve) => [curve.classes('lit'), curve.classes('faded')])).toEqual([
            [false, true],
            [true, false],
        ])
        await items[1]?.trigger('pointerleave')
        expect(wrapper.findAll('.lit, .faded')).toHaveLength(0)
        await items[0]?.trigger('focusin')
        expect(wrapper.find('.curve').classes('lit')).toBe(true)
        await items[0]?.trigger('focusout')
        expect(wrapper.findAll('.lit')).toHaveLength(0)
        await wrapper.findAll('.rendered-notes li')[0]?.trigger('pointerenter')
        expect(wrapper.findAll('.rendered.lit')).toHaveLength(1)
        expect(wrapper.findAll('.curve.faded').length).toBeGreaterThan(0)
    })

    it('fades nothing when the legend entry pointed at is no longer drawn', async () => {
        visit.compareState.tool = 'atlas'
        const wrapper = await mountPage('bigscreen-beyond-2')
        const issue = /#(\d+)/.exec(legend(wrapper)[0] ?? '')?.[1] ?? ''
        const rowOf = (ticked: boolean) =>
            wrapper.findAll('tbody tr.clickable').find((row) => row.text().includes(`#${issue}`) === ticked)

        await rowOf(false)?.trigger('click')
        await wrapper.findAll('.legend li').find((item) => item.text().includes(`#${issue}`))?.trigger('pointerenter')
        expect(wrapper.findAll('.curve.faded')).toHaveLength(1)
        await rowOf(true)?.trigger('click')
        expect(wrapper.findAll('.curve')).toHaveLength(1)
        expect(wrapper.findAll('.lit, .faded')).toHaveLength(0)
    })
})
