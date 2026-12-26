// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import ComparePage from '../../src/pages/ComparePage.vue'
import { serveSite, type ServedSite } from './serveSite'
import { siteFiles, testHmdQuest, vrhpBeyond, vrhpIndex } from './siteFixtures'
import { clickButton } from './pageQueries'
import { fakeKeyboard, freshVisitState, providedPageBrowser, type FakeKeyboard, type VisitState } from './visitState'

let site: ServedSite
let visit: VisitState
let keyboard: FakeKeyboard

enableAutoUnmount(afterEach)

beforeEach(() => {
    site = serveSite(siteFiles())
    visit = freshVisitState(site.publishedFiles)
    keyboard = fakeKeyboard()
})

async function mountPage(view: 'table' | 'radar' = 'table'): Promise<VueWrapper> {
    const provide = { ...visit.provide, ...providedPageBrowser({ onKeyDown: keyboard.onKeyDown }) }
    const wrapper = mount(ComparePage, { global: { provide }, props: { view } })

    await flushPromises()
    return wrapper
}

const pickTool = (wrapper: VueWrapper, name: string): Promise<void> => clickButton(wrapper, name, '.segmented button')

const rowNames = (wrapper: VueWrapper): string[] =>
    wrapper.findAll('tbody tr').map((row) => row.find('.text-cell').text().replace(/\s+/g, ' '))

const slotsOf = (headset: string): number[] => (visit.compareState.measures.get(headset) ?? []).map((pick) => pick.slot)

const cellsOf = (wrapper: VueWrapper, rowIndex: number): string[] =>
    wrapper.findAll('tbody tr').at(rowIndex)?.findAll('td').slice(2).map((cell) => cell.text()) ?? []

describe('ComparePage data', () => {
    it('says when nothing is published yet', async () => {
        site.files.clear()
        const wrapper = mount(ComparePage, { global: { provide: { ...visit.provide, ...providedPageBrowser() } } })

        expect(wrapper.text()).toContain('Loading the measures')
        await flushPromises()
        expect(wrapper.text().split('No measures are published yet')).toHaveLength(2)
        expect(wrapper.find('table').exists()).toBe(false)
        expect(wrapper.find('[aria-label="Filters"]').exists()).toBe(false)
        expect(wrapper.text()).not.toContain('Pick a measuring tool first')
    })

    it('shows the visitor’s own measures when nothing is published yet', async () => {
        site.files.clear()
        visit.localMeasures.compareLocalMeasure(visit.localMeasures.addLocalMeasure(vrhpBeyond))
        const wrapper = await mountPage()

        expect(wrapper.text().split('No measures are published yet')).toHaveLength(2)
        expect(wrapper.findAll('.measure-row')).toHaveLength(1)
        expect(wrapper.find('.measure-row .text-cell').text()).toBe('Bigscreen Beyond 2 · you')
    })

    it('shows no layout until the index has loaded', () => {
        const wrapper = mount(ComparePage, { global: { provide: { ...visit.provide, ...providedPageBrowser() } } })

        expect(wrapper.find('.side-layout').exists()).toBe(false)
    })

    it('reports data it cannot use, and shows no table', async () => {
        site.files.set('data/index.json', '{"version":9}')
        const wrapper = await mountPage()

        expect(wrapper.text()).toContain("couldn't be loaded")
        await pickTool(wrapper, 'VR Headset Picker')
        expect(wrapper.find('table').exists()).toBe(false)
    })

    it('stays empty until a tool is picked, then loads only that tool', async () => {
        const wrapper = await mountPage()

        expect(wrapper.text()).toContain('Pick a measuring tool first')
        expect(wrapper.find('table').exists()).toBe(false)
        expect(wrapper.text()).toContain('Pick a tool to see how many measures match')
        await clickButton(wrapper, 'VR Headset Picker')
        expect(site.requested.filter((path) => path.startsWith('data/aggregates/'))).toEqual([
            'data/aggregates/vrhp/bigscreen-beyond-2.json',
            'data/aggregates/vrhp/valve-index.json',
            'data/aggregates/vrhp/htc-vive.json',
        ])
        expect(rowNames(wrapper)).toEqual(['Valve Index', 'Bigscreen Beyond 2', "HTC Vivecouldn't load"])
        expect(wrapper.findAll('th button').map((button) => button.text())).toEqual([
            'Highest width L / R ▾',
            'Highest height L / R',
            'Highest horizontal',
            'Highest vertical',
            'Outer corner',
            'Measures',
            'Width gap L / R',
        ])
        expect(cellsOf(wrapper, 0)).toEqual(['103.0° / 103.0°', '102.0° / 102.0°', '116.0°', '102.0°', '62.0°', '1', '—'])
        expect(cellsOf(wrapper, 1)).toEqual(['97.0° / 95.8°', '96.9° / 96.7°', '109.2°', '96.9°', '59.0°', '3', '0.0° / 0.9°'])
        expect(cellsOf(wrapper, 2)).toEqual(['—', '—', '—', '—', '—', '—', '—'])
        expect(site.requested.filter((path) => path.startsWith('data/rendered/'))).toEqual([
            'data/rendered/bigscreen-beyond-2.json',
            'data/rendered/valve-index.json',
        ])
        expect(wrapper.text()).toContain("VR Headset Picker measures each eye from the direction that eye's picture faces")
        expect(wrapper.find('.match-count').text().replace(/\s+/g, ' ')).toBe('4 of 4 VR Headset Picker measures match')
    })

    it('shows a tool without measures as empty', async () => {
        site.files.set('data/index.json', JSON.stringify({ version: 1, headsets: { wimfov: { 'bigscreen-beyond-2': { count: 1, pages: 1 } } } }))
        const wrapper = await mountPage()

        await pickTool(wrapper, 'TestHMD')
        expect(wrapper.text()).toContain('No TestHMD measures are published yet.')
    })

    it('waits for the new tool’s figures before picking the widest for the radar', async () => {
        const wrapper = await mountPage()

        await pickTool(wrapper, 'VR Headset Picker')
        await wrapper.findAll('.segmented button')[2]?.trigger('click')
        await wrapper.setProps({ view: 'radar' })
        expect(visit.compareState.picks).toEqual([])
        await flushPromises()
        expect(visit.compareState.picks).toEqual([{ key: 'bigscreen-beyond-2', slot: 1 }])
    })

    it('says it is loading a tool until its figures arrive', async () => {
        const wrapper = await mountPage()

        await wrapper.findAll('.segmented button')[2]?.trigger('click')
        expect(wrapper.text()).toContain('Loading the WIMFOV measures')
        await flushPromises()
        expect(rowNames(wrapper)).toEqual(['Bigscreen Beyond 2'])
    })
})

describe('ComparePage table', () => {
    it('sorts by the column clicked, either way', async () => {
        const wrapper = await mountPage()

        await pickTool(wrapper, 'VR Headset Picker')
        await clickButton(wrapper, 'Highest height L / R')
        expect(wrapper.findAll('th')[3]?.attributes('aria-sort')).toBe('descending')
        await clickButton(wrapper, 'Highest height L / R ▾')
        expect(wrapper.findAll('th')[3]?.attributes('aria-sort')).toBe('ascending')
        expect(rowNames(wrapper)).toEqual(['Bigscreen Beyond 2', 'Valve Index', "HTC Vivecouldn't load"])
    })

    it('adds columns, as each tool offers them', async () => {
        const wrapper = await mountPage()

        await pickTool(wrapper, 'VR Headset Picker')
        await clickButton(wrapper, 'Rendered horizontal (link)')
        await clickButton(wrapper, 'Rendered overlap (link)')
        expect(wrapper.findAll('th button').map((button) => button.text()).slice(-2)).toEqual([
            'Rendered horizontal (link)',
            'Rendered overlap (link)',
        ])
        expect(cellsOf(wrapper, 0).slice(-2)).toEqual(['—', '—'])
        expect(cellsOf(wrapper, 1).slice(-2)).toEqual(['109.2°', '84.3°'])
        await pickTool(wrapper, 'FOV Atlas')
        expect(wrapper.findAll('th button').map((button) => button.text())).toEqual([
            'Area ▾',
            'Highest horizontal',
            'Highest vertical',
            'Diagonal',
            'Overlap °',
            'Measures',
            'Rendered horizontal',
            'Gap to rendered',
        ])
        expect(cellsOf(wrapper, 0)).toEqual(['39.6 %', '113.4°', '97.7°', '105.0°', '85.0°', '2', '134.0°', '10.6°'])
        await clickButton(wrapper, 'Rendered horizontal (model average)')
        expect(cellsOf(wrapper, 0).at(-1)).toBe('129.0°')
        await pickTool(wrapper, 'WIMFOV')
        expect(wrapper.findAll('.chip').map((chip) => chip.text()).filter((label) => label.includes('endered') || label.includes('Gap'))).toEqual([])
    })

    it('filters by any ticked choice within a group, and every group', async () => {
        const wrapper = await mountPage()

        await pickTool(wrapper, 'VR Headset Picker')
        await clickButton(wrapper, 'Deep-set')
        expect(wrapper.find('.match-count').text()).toContain('1 of 4')
        expect(rowNames(wrapper)).toContain('Valve Indexno match')
        await clickButton(wrapper, 'In between')
        await clickButton(wrapper, 'Almost flush')
        expect(visit.compareState.filters.eyeDepth).toEqual([])
        await clickButton(wrapper, 'Looked around')
        expect(wrapper.find('.match-count').text()).toContain('1 of 4')
        await clickButton(wrapper, 'Reset to “Any”')
        expect(visit.compareState.filters.gaze).toEqual([])
        await clickButton(wrapper, 'Low')
        const anyChip = wrapper.findAll('.chip').filter((chip) => chip.text() === 'Any')[1]

        await anyChip?.trigger('click')
        expect(visit.compareState.filters.noseBridge).toEqual([])
    })

    it('opens a headset’s page from its row', async () => {
        const wrapper = await mountPage()

        await pickTool(wrapper, 'VR Headset Picker')
        await wrapper.findAll('tbody tr')[0]?.trigger('click')
        expect(visit.navigated).toEqual([{ page: 'headset', headset: 'valve-index' }])
    })

    it('ticks headsets for the radar, up to the colours it has', async () => {
        const wrapper = await mountPage()

        await pickTool(wrapper, 'VR Headset Picker')
        await wrapper.findAll('tbody input[type="checkbox"]')[1]?.trigger('change')
        expect(wrapper.find('.pick-bar').text()).toContain('1 selected: Bigscreen Beyond 2')
        expect(wrapper.findAll('tbody .swatch')[1]?.classes()).toContain('series-1')
        visit.compareState.picks = Array.from({ length: 8 }, (_, pickIndex) => ({ key: `headset-${String(pickIndex)}`, slot: pickIndex + 1 }))
        await flushPromises()
        expect(wrapper.text()).toContain('The radar shows up to 8 headsets and measures at once.')
        expect(wrapper.findAll('tbody input[type="checkbox"]')[0]?.attributes('disabled')).toBeDefined()
        await clickButton(wrapper, 'Clear')
        expect(visit.compareState.picks).toEqual([])
    })
})

describe('ComparePage radar', () => {
    it('shows the ticked headsets, outlined by the model’s averaged pictures, warning when units differ', async () => {
        const wrapper = await mountPage()

        visit.compareState.radar.showRenderedAverage = true

        await pickTool(wrapper, 'VR Headset Picker')
        await wrapper.findAll('tbody input[type="checkbox"]')[0]?.trigger('change')
        await clickButton(wrapper, 'Show on radar')
        expect(visit.navigated.at(-1)).toEqual({ page: 'compare', view: 'radar' })
        await wrapper.setProps({ view: 'radar' })
        expect(wrapper.find('.radar-chart').exists()).toBe(true)
        expect(wrapper.findAll('.curve')).toHaveLength(1)
        expect(wrapper.find('.legend').text()).toBe('Valve Index · widest measure: #4 by amber-kite')
        expect(wrapper.find('.legend a').attributes('href')).toBe('https://github.com/pnguyen9/FOV-Atlas/issues/4')
        expect(wrapper.findAll('.rendered path')).toHaveLength(2)
        expect(wrapper.find('.rendered-notes').text()).toContain(
            'Valve Index: model average over 2 FOV Atlas measures. Headsets of this model differ by up to 10.0°.',
        )
        expect(wrapper.find('.rendered-notes .unit-warning').text()).toBe('Headsets of this model differ by up to 10.0°')
        expect(wrapper.text()).toContain("taken from the direction each eye's picture faces, as VR Headset Picker does")
    })

    it('says when a VR Headset Picker model has no averaged pictures', async () => {
        const index = JSON.parse(site.files.get('data/index.json') ?? '{}') as { rendered: Record<string, number> }

        site.files.set('data/index.json', JSON.stringify({ ...index, rendered: { 'bigscreen-beyond-2': 2 } }))
        const wrapper = await mountPage('radar')

        visit.compareState.radar.showRenderedAverage = true

        await pickTool(wrapper, 'VR Headset Picker')
        visit.compareState.picks = [{ key: 'valve-index', slot: 1 }]
        await flushPromises()
        expect(wrapper.findAll('.rendered path')).toHaveLength(0)
        expect(wrapper.find('.rendered-notes').text()).toContain('Valve Index: no average yet, as it needs a FOV Atlas measure without driver tuning')
    })

    it('tells a model average that failed to load from a model without one', async () => {
        site.failing.add('data/rendered/valve-index.json')
        const wrapper = await mountPage('radar')

        visit.compareState.radar.showRenderedAverage = true

        await pickTool(wrapper, 'VR Headset Picker')
        visit.compareState.picks = [{ key: 'valve-index', slot: 1 }]
        await flushPromises()
        expect(wrapper.findAll('.rendered path')).toHaveLength(0)
        expect(wrapper.find('.rendered-notes').text()).toContain(
            "Valve Index: the model's average rendered field of view couldn't be loaded. Try again in a moment",
        )
        expect(wrapper.find('.rendered-notes').text()).not.toContain('no average yet')
    })

    it('outlines each eye’s picture for FOV Atlas by the ticked measure’s own headset, and by the model’s average beside a stock one', async () => {
        const wrapper = await mountPage('radar')
        const notes = () => wrapper.find('.rendered-notes')

        await pickTool(wrapper, 'FOV Atlas')
        visit.compareState.picks = [{ key: 'bigscreen-beyond-2', slot: 1 }]
        await flushPromises()
        expect(wrapper.findAll('.rendered.own path')).toHaveLength(2)
        expect(notes().text()).toContain('read from the headset while measuring')
        await wrapper.find('input.show-rendered-average').setValue(true)
        // The highest is driver tuned: the model's average doesn't stand for it.
        expect(wrapper.findAll('.rendered.average path')).toHaveLength(0)
        expect(notes().text()).not.toContain('model average')
        visit.compareState.measures = new Map([['bigscreen-beyond-2', [{ key: '11', slot: 1 }, { key: '10', slot: 2 }]]])
        await flushPromises()
        expect(wrapper.findAll('.rendered.average path')).toHaveLength(2)
        expect(wrapper.findAll('.rendered.own path')).toHaveLength(4)
        expect(notes().text()).toContain('Bigscreen Beyond 2: model average over 2 FOV Atlas measures')
        expect(notes().findAll('.legend-line.average')).toHaveLength(1)
        expect(notes().findAll('.legend-line.own')).toHaveLength(2)
        await clickButton(wrapper, 'Left')
        expect(wrapper.findAll('.rendered path')).toHaveLength(3)
        await wrapper.find('input.show-rendered-own').setValue(false)
        expect(wrapper.findAll('.rendered path')).toHaveLength(1)
        await wrapper.find('input.show-rendered-average').setValue(false)
        expect(wrapper.findAll('.rendered path')).toHaveLength(0)
        expect(notes().exists()).toBe(false)
    })

    it('opens from the view switch, and unticks a headset from its list', async () => {
        const wrapper = await mountPage()

        await pickTool(wrapper, 'VR Headset Picker')
        await clickButton(wrapper, 'Radar')
        expect(visit.navigated.at(-1)).toEqual({ page: 'compare', view: 'radar' })
        await wrapper.setProps({ view: 'radar' })
        await clickButton(wrapper, 'Valve Index')
        expect(visit.compareState.picks.map((pick) => pick.key)).toEqual(['bigscreen-beyond-2'])
    })

    it('draws nothing for headsets with no matching measure', async () => {
        const wrapper = await mountPage('radar')

        await pickTool(wrapper, 'FOV Atlas')
        visit.compareState.filters.eyeDepth = ['deep-set']
        await flushPromises()
        expect(wrapper.find('.empty').text()).toContain('Nothing to draw')
        expect(wrapper.find('.radar-panel').text()).not.toContain('Bigscreen Beyond 2 · no matching')
    })

    it('switches eye', async () => {
        const wrapper = await mountPage('radar')

        await pickTool(wrapper, 'VR Headset Picker')
        const points = (): number => wrapper.findAll('.curve > .point').length
        const oneEyeLetters = (): string[] => wrapper.findAll('.curve .one-eye text').map((letter) => letter.text())
        const key = (): string => wrapper.find('.unmeasured-key').text()

        // Either eye: the four edges both eyes have, each eye's own diagonal set beside them.
        expect(points()).toBe(8)
        expect(oneEyeLetters()).toEqual(['L', 'R', 'L', 'R'])
        expect(wrapper.find('.curve .one-eye title').text()).toContain('Down-left')
        expect(wrapper.find('.curve .one-eye title').text()).toContain('left eye only')
        // Pointing at a dot shows its own angle; a mouse leaving hides it, a finger lifting keeps it till the next tap.
        const tooltip = (): string | null => (wrapper.find('.tooltip').exists() ? wrapper.find('.tooltip text').text() : null)

        await wrapper.find('.curve .point').trigger('pointerenter')
        expect(tooltip()).toMatch(/^Up: \d+\.\d°$/)
        await wrapper.find('.curve .point').trigger('pointerleave', { pointerType: 'mouse' })
        expect(tooltip()).toBeNull()
        await wrapper.find('.curve .one-eye').trigger('pointerdown')
        await wrapper.find('.curve .one-eye').trigger('pointerleave', { pointerType: 'touch' })
        expect(tooltip()).toMatch(/^Down-left: \d+\.\d°, left eye only$/)
        await wrapper.find('.radar-chart').trigger('pointerdown')
        expect(tooltip()).toBeNull()
        expect(wrapper.findAll('.curve .edge.unmeasured')).toHaveLength(2)
        expect(key()).toContain("Short dashes mark directions VR Headset Picker doesn't measure")
        expect(key()).toContain('Angles measured on one eye only')
        await clickButton(wrapper, 'Overlap')
        expect(points()).toBe(8)
        expect(oneEyeLetters()).toHaveLength(4)
        await clickButton(wrapper, 'Left')
        expect(points()).toBe(10)
        expect(oneEyeLetters()).toEqual([])
        expect(key()).not.toContain('one eye only')
    })

    it('lists each shape’s own size above the radar, in its colour, hidden when nothing is selected', async () => {
        const wrapper = await mountPage('radar')

        await pickTool(wrapper, 'VR Headset Picker')
        const lines = (): string[][] =>
            wrapper.findAll('.shape-figures li').map((line) => [
                line.classes().find((name) => name.startsWith('series-')) ?? '',
                line.find('.shape-name').text(),
                ...line.findAll('.figure').map((figure) => `${figure.find('dt').text()}: ${figure.find('dd').text()}`),
            ])

        expect(wrapper.find('.shape-figures').attributes('aria-label')).toBe('Size of each shape on the radar')
        expect(lines()).toHaveLength(2)
        expect(lines().map(([, name]) => name)).toEqual(
            wrapper.findAll('.legend li').map((entry) => entry.text().split(' · ')[0]),
        )
        expect(lines()[0]?.slice(2).map((figure) => figure.split(':')[0])).toEqual(['Width', 'Height', 'Width L / R', 'Height L / R', 'Outer corner'])
        expect(lines().map(([colour]) => colour)).toEqual(
            wrapper.findAll('.legend li').map((entry) => entry.classes().find((name) => name.startsWith('series-'))),
        )
        await wrapper.find('input.show-mean').setValue(true)
        expect(lines()).toHaveLength(4)
        await pickTool(wrapper, 'TestHMD')
        expect(lines()[0]?.slice(2).map((figure) => figure.split(':')[0])).toEqual(['Width', 'Height'])
        visit.compareState.picks = []
        await flushPromises()
        expect(wrapper.find('.shape-figures').exists()).toBe(false)
    })

    it('also shows each headset’s mean beside its highest when asked, in both views, saying which line is which', async () => {
        const wrapper = await mountPage('radar')

        visit.compareState.radar.showRenderedAverage = true

        await pickTool(wrapper, 'VR Headset Picker')
        expect(visit.compareState.radar.showMean).toBe(false)
        expect(wrapper.findAll('.curve.mean')).toHaveLength(0)
        await wrapper.find('input.show-mean').setValue(true)
        expect(wrapper.findAll('.curve.mean')).toHaveLength(2)
        expect(wrapper.findAll('.curve.mean.filled')).toHaveLength(0)
        expect(wrapper.findAll('.curve.mean .one-eye')).toHaveLength(0)
        expect(wrapper.findAll('.curve.mean .edge.unmeasured')).toHaveLength(2)
        expect(wrapper.findAll('.legend .legend-mean')).toHaveLength(2)
        expect(wrapper.find('.legend').text()).toContain('Bigscreen Beyond 2 · mean (n=3)')
        expect(wrapper.find('.line-key').text()).toBe(
            'Solid lines are single measures, dash-dotted lines the mean in each direction, and the outlines below the rendered field of view.',
        )
        await wrapper.find('input.show-rendered-average').setValue(false)
        expect(wrapper.find('.line-key').text()).toBe('Solid lines are single measures, dash-dotted lines the mean in each direction.')
        await clickButton(wrapper, 'What you see')
        expect(wrapper.findAll('.curve.mean')).toHaveLength(2)
        expect(wrapper.find('.line-key').exists()).toBe(true)
        await clickButton(wrapper, 'Shape')
        await wrapper.find('input.show-mean').setValue(false)
        expect(wrapper.findAll('.curve.mean')).toHaveLength(0)
    })

    it('shows what you see through one headset at a time', async () => {
        const wrapper = await mountPage('radar')

        await pickTool(wrapper, 'VR Headset Picker')
        await clickButton(wrapper, 'What you see')
        expect(wrapper.find('.scene').exists()).toBe(true)
        expect(wrapper.find('.both-eyes').exists()).toBe(true)
        expect(wrapper.findAll('.both-eyes.unmeasured')).toHaveLength(1)
        expect(wrapper.text()).toContain('through the widest measure on the Valve Index (what either eye sees)')
        await clickButton(wrapper, 'Bigscreen Beyond 2', '.radar-panel button')
        expect(wrapper.text()).toContain('widest measure on the Bigscreen Beyond 2')
        expect(wrapper.find('.curve.emphasised').classes()).toContain('series-2')
        expect(wrapper.find('.scene image').exists()).toBe(false)
        expect(wrapper.find('.scene path').exists()).toBe(true)
        expect(wrapper.text()).toContain('The cockpit is a real 360° photo.')
        await clickButton(wrapper, 'Cockpit')
        expect(wrapper.find('.scene image').attributes('href')).toBe('/scenes/cockpit.webp')
        await clickButton(wrapper, 'Sports car')
        expect(wrapper.find('.scene image').attributes('href')).toBe('/scenes/car.webp')
        await clickButton(wrapper, 'Grid void')
        expect(visit.compareState.radar.scene).toBe('void')
        expect(wrapper.find('.scene image').exists()).toBe(false)
        await clickButton(wrapper, 'Right')
        expect(wrapper.find('.both-eyes').exists()).toBe(false)
    })

    it('fills the window until closed or Escape is pressed', async () => {
        const wrapper = await mountPage('radar')

        await pickTool(wrapper, 'VR Headset Picker')
        await clickButton(wrapper, '⤢ Enlarge')
        expect(wrapper.find('.radar-panel').classes()).toContain('enlarged')
        keyboard.press('Escape')
        await flushPromises()
        expect(wrapper.find('.radar-panel').classes()).not.toContain('enlarged')
        await clickButton(wrapper, '⤢ Enlarge')
        await clickButton(wrapper, '✕ Close')
        expect(wrapper.find('.radar-panel').classes()).not.toContain('enlarged')
    })

    it('draws a tool that measures both eyes at once as one shape', async () => {
        const wrapper = await mountPage('radar')

        await pickTool(wrapper, 'TestHMD')
        expect(wrapper.text()).toContain('TestHMD measures both eyes together.')
        await clickButton(wrapper, 'What you see')
        expect(wrapper.find('.both-eyes').exists()).toBe(false)
    })

    it('says when a tool has no headset to pick', async () => {
        site.files.set('data/index.json', JSON.stringify({ version: 1, headsets: { vrhp: { 'valve-index': { count: 1, pages: 1 } } } }))
        const wrapper = await mountPage('radar')

        await pickTool(wrapper, 'WIMFOV')
        expect(wrapper.text()).toContain('No headset has WIMFOV measures yet.')
    })
})

describe('ComparePage picked measures', () => {
    const tabSection = (wrapper: VueWrapper) => wrapper.find('.picked-measures')
    const tabAuthors = (wrapper: VueWrapper): string[] => tabSection(wrapper).findAll('a[title^="Every measure sent by"]').map((link) => link.text())
    const tickedAuthors = (wrapper: VueWrapper): string[] =>
        tabSection(wrapper)
            .findAll('tbody tr')
            .filter((row) => (row.find('input').element as HTMLInputElement).checked)
            .map((row) => row.find('a').text())
    const measureRowNames = (wrapper: VueWrapper): string[] =>
        wrapper.findAll('.measure-row').map((row) => row.find('.text-cell').text().replace(/\s+/g, ' '))
    const tickHeadset = async (wrapper: VueWrapper, name: string): Promise<void> => {
        await wrapper.find(`input[aria-label="Show ${name} on the radar"]`).trigger('change')
        await flushPromises()
    }
    const tickInTab = async (wrapper: VueWrapper, author: string): Promise<void> => {
        const row = tabSection(wrapper).findAll('tbody tr').find((candidate) => candidate.find('a').text() === author)

        if (row === undefined) throw new Error(`no row by ${author}`)
        await row.find('input').trigger('change')
        await flushPromises()
    }

    it('opens a tab per ticked headset, its highest ticked, standing for it in the table', async () => {
        const wrapper = await mountPage()

        await pickTool(wrapper, 'VR Headset Picker')
        expect(tabSection(wrapper).exists()).toBe(false)
        await tickHeadset(wrapper, 'Bigscreen Beyond 2')
        await flushPromises()
        expect(tabSection(wrapper).text()).toContain('Tick the measures that represent each headset')
        expect(tabAuthors(wrapper)).toEqual(['nova-wren', 'quiet-owl', 'lens-fox'])
        expect(tickedAuthors(wrapper)).toEqual(['lens-fox'])
        expect(tabSection(wrapper).find('input[aria-label="Show the measure sent by lens-fox in issue 3 on the radar"]').exists()).toBe(true)
        expect(measureRowNames(wrapper)).toEqual(['Bigscreen Beyond 2 · lens-fox #3'])
        expect(wrapper.find('.measure-row input').attributes('aria-label')).toBe('Stop comparing the measure sent by lens-fox in issue 3')
        expect(wrapper.find('.group-row').text()).toBe('Picked measures')
        expect(wrapper.find('.measure-row .swatch').classes()).toContain('series-1')
        expect(wrapper.find('.measure-row').findAll('td').slice(2).map((cell) => cell.text()))
            .toEqual(['97.0° / 95.8°', '96.9° / 96.7°', '109.2°', '96.9°', '59.0°', '1', '0.0° / 0.9°'])
        await tickHeadset(wrapper, 'Valve Index')
        await flushPromises()
        expect(wrapper.findAll('.picked-measures .segmented button').map((button) => button.text())).toEqual(['Bigscreen Beyond 2', 'Valve Index'])
        expect(measureRowNames(wrapper)).toEqual(['Valve Index · amber-kite #4', 'Bigscreen Beyond 2 · lens-fox #3'])
        await clickButton(wrapper, 'Valve Index')
        expect(tabAuthors(wrapper)).toEqual(['amber-kite'])
    })

    it('adds and removes measures in their own colours, on the radar too', async () => {
        const wrapper = await mountPage()

        visit.compareState.radar.showRenderedAverage = true

        await pickTool(wrapper, 'VR Headset Picker')
        await tickHeadset(wrapper, 'Bigscreen Beyond 2')
        await flushPromises()
        await tickInTab(wrapper, 'nova-wren')
        expect(visit.compareState.measures.get('bigscreen-beyond-2')).toEqual([
            { key: '3', slot: 1 },
            { key: '12', slot: 2 },
        ])
        expect(measureRowNames(wrapper)).toHaveLength(2)
        await wrapper.setProps({ view: 'radar' })
        expect(wrapper.findAll('.curve')).toHaveLength(2)
        expect(wrapper.find('.legend').text()).toContain('Bigscreen Beyond 2 · widest measure: #3 by lens-fox')
        expect(wrapper.find('.legend').text()).toContain('Bigscreen Beyond 2: #12 by nova-wren')
        expect(wrapper.find('.rendered-notes').text()).toContain('Bigscreen Beyond 2: model average over')
        await clickButton(wrapper, 'What you see')
        expect(wrapper.findAll('.radar-panel .segmented button').map((button) => button.text())).toContain('Bigscreen Beyond 2 #12')
        await clickButton(wrapper, 'Bigscreen Beyond 2 #12')
        expect(wrapper.text()).toContain('through the measure nova-wren sent in issue #12 on the Bigscreen Beyond 2')
        await clickButton(wrapper, 'Shape')
        await tickInTab(wrapper, 'lens-fox')
        expect(visit.compareState.measures.get('bigscreen-beyond-2')).toEqual([{ key: '12', slot: 2 }])
        await tickInTab(wrapper, 'quiet-owl')
        expect(slotsOf('bigscreen-beyond-2')).toEqual([2, 1])
        await wrapper.setProps({ view: 'table' })
        await wrapper.findAll('.measure-row input')[0]?.trigger('change')
        await flushPromises()
        expect(visit.compareState.measures.get('bigscreen-beyond-2')).toHaveLength(1)
        await clickButton(wrapper, 'Highest')
        expect(visit.compareState.measures.get('bigscreen-beyond-2')).toEqual([{ key: '3', slot: 1 }])
    })

    it('draws only the outline and the mean of a headset with nothing ticked', async () => {
        const wrapper = await mountPage('radar')

        visit.compareState.radar.showRenderedAverage = true

        await pickTool(wrapper, 'VR Headset Picker')
        visit.compareState.measures = new Map([...visit.compareState.measures, ['valve-index', []]])
        await flushPromises()
        expect(wrapper.find('.legend').text()).not.toContain('Valve Index')
        expect(wrapper.find('.rendered-notes').text()).not.toContain('Valve Index')
        await wrapper.find('input.show-mean').setValue(true)
        expect(wrapper.find('.legend').text()).toContain('Valve Index · mean (n=1)')
    })

    it('loads older pages for a ticked measure, and drops one the filters hide', async () => {
        visit.compareState.tool = 'vrhp'
        visit.compareState.picks = [{ key: 'bigscreen-beyond-2', slot: 1 }]
        visit.compareState.measures = new Map([['bigscreen-beyond-2', [{ key: '5', slot: 1 }]]])
        const wrapper = await mountPage()

        expect(measureRowNames(wrapper)).toEqual(['Bigscreen Beyond 2 · quiet-owl #5'])
        visit.compareState.filters.eyeDepth = ['almost-flush']
        await flushPromises()
        expect(visit.compareState.measures.get('bigscreen-beyond-2')).toEqual([])
        expect(wrapper.find('.measure-row').exists()).toBe(false)
    })

    it('drops the measures when the headsets are cleared, or when the tool changes, ticking the new tool’s highest', async () => {
        const wrapper = await mountPage()

        await pickTool(wrapper, 'VR Headset Picker')
        await tickHeadset(wrapper, 'Valve Index')
        await flushPromises()
        expect(visit.compareState.measures.size).toBe(1)
        await pickTool(wrapper, 'VR Headset Picker')
        expect(visit.compareState.measures.size).toBe(1)
        await clickButton(wrapper, 'Clear')
        expect(visit.compareState.measures.size).toBe(0)
        await tickHeadset(wrapper, 'Valve Index')
        await flushPromises()
        expect(visit.compareState.measures.get('valve-index')).toEqual([{ key: '4', slot: 1 }])
        await pickTool(wrapper, 'FOV Atlas')
        expect(visit.compareState.measures.get('valve-index')).toEqual([{ key: '14', slot: 1 }])
    })

    it('says when a headset’s measures fail to load, and tries again', async () => {
        site.failing.add('data/submissions/vrhp/valve-index/0.json')
        const wrapper = await mountPage()

        await pickTool(wrapper, 'VR Headset Picker')
        await tickHeadset(wrapper, 'Valve Index')
        await flushPromises()
        expect(tabSection(wrapper).text()).toContain("Some measures couldn't be loaded.")
        expect(visit.compareState.measures.has('valve-index')).toBe(false)
        site.failing.delete('data/submissions/vrhp/valve-index/0.json')
        await clickButton(wrapper, 'Try again')
        expect(tabAuthors(wrapper)).toEqual(['amber-kite'])
    })
})

describe('ComparePage local measures', () => {
    const tabSection = (wrapper: VueWrapper) => wrapper.find('.picked-measures')

    it('shows one beside its headset’s highest, never in the figures', async () => {
        visit.localMeasures.compareLocalMeasure(visit.localMeasures.addLocalMeasure(vrhpBeyond))
        const wrapper = await mountPage()

        expect(wrapper.findAll('.measure-row').map((row) => row.find('.text-cell').text().replace(/\s+/g, ' '))).toEqual([
            'Bigscreen Beyond 2 · you',
            'Bigscreen Beyond 2 · lens-fox #3',
        ])
        expect(wrapper.find('.match-count').text()).toContain('4 of 4')
        expect(tabSection(wrapper).find('tbody tr').text()).toContain('youcompare only')
        expect(wrapper.find('input[aria-label="Stop comparing your measure"]').exists()).toBe(true)
    })

    it('draws it dashed on the radar, named "you"', async () => {
        visit.localMeasures.compareLocalMeasure(visit.localMeasures.addLocalMeasure(vrhpIndex))
        const wrapper = await mountPage('radar')

        expect(wrapper.find('.curve.dashed').exists()).toBe(true)
        expect(wrapper.find('.legend').text()).toContain('Valve Index · you')
        await clickButton(wrapper, 'What you see')
        await clickButton(wrapper, 'Valve Index · you')
        expect(wrapper.text()).toContain('through your measure on the Valve Index')
    })

    it('gives a headset with only the visitor’s measure of the tool a row with its model’s average, until it is removed', async () => {
        visit.localMeasures.compareLocalMeasure(visit.localMeasures.addLocalMeasure({ ...testHmdQuest, headset: 'valve-index' }))
        const wrapper = await mountPage()
        const headsetRows = (): string[] => wrapper.find('table').findAll('tbody tr.clickable').map((row) => row.find('.text-cell').text())

        expect(headsetRows()).toContain('Valve Indexno match')
        expect(wrapper.find('.unit-warning').text()).toContain('Valve Index: headsets of this model differ by up to 10.0°')
        await clickButton(wrapper, 'Remove')
        expect(headsetRows()).toEqual(['Meta Quest 2'])
    })

    it('leaves the visitor’s choice alone once a published measure is ticked beside it', async () => {
        const issue = visit.localMeasures.addLocalMeasure(vrhpBeyond)

        visit.compareState.tool = 'vrhp'
        visit.compareState.picks = [{ key: 'bigscreen-beyond-2', slot: 1 }]
        visit.compareState.measures = new Map([['bigscreen-beyond-2', [{ key: String(issue), slot: 2 }, { key: '3', slot: 1 }]]])
        await mountPage()
        expect(slotsOf('bigscreen-beyond-2')).toEqual([2, 1])
    })
})
