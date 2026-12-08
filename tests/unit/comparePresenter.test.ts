import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createApp, effectScope, ref, shallowRef, type EffectScope } from 'vue'
import { useComparePresenter, useToolFigures, type ComparePresenter, type ToolFigures } from '../../src/pages/compare/useComparePresenter'
import type { CompareView } from '../../src/lib/hashRoute'
import { loadIndex, type Loaded } from '../../src/lib/siteData'
import type { Tool } from '../../src/lib/submission'
import { headsetsOf, type DataIndex } from '../../src/lib/submissionStore'
import { compareStateKey } from '../../src/state/compareState'
import { localMeasuresKey } from '../../src/state/localMeasures'
import { serveSite, type ServedSite } from './serveSite'
import { siteFiles, vrhpBeyond } from './siteFixtures'
import { freshVisitState, type VisitState } from './visitState'

let site: ServedSite
let visit: VisitState
let scopes: EffectScope[] = []

beforeEach(() => {
  site = serveSite(siteFiles())
  visit = freshVisitState()
})

afterEach(() => {
  for (const scope of scopes) scope.stop()
  scopes = []
  vi.unstubAllGlobals()
})

/** Runs a composable with the visit's state provided, as the app root provides it, without mounting a page. */
function runWithVisit<Result>(composable: () => Result): Result {
  const app = createApp({})
  app.provide(compareStateKey, visit.compareState)
  app.provide(localMeasuresKey, visit.localMeasures)
  const scope = effectScope()
  scopes.push(scope)
  const result = app.runWithContext(() => scope.run(composable))
  if (result === undefined) throw new Error('the scope did not run')
  return result
}

async function loadedIndex(): Promise<Loaded<DataIndex>> {
  const index = await loadIndex()
  site.requested.length = 0
  return index
}

interface Started {
  readonly presenter: ComparePresenter
  readonly view: { value: CompareView }
}

async function startPresenter(initialView: CompareView = 'table'): Promise<Started> {
  const index = shallowRef<Loaded<DataIndex> | null>(await loadedIndex())
  const view = ref<CompareView>(initialView)
  const presenter = runWithVisit(() => useComparePresenter({ index, view: () => view.value }))
  await flushPromises()
  return { presenter, view }
}

const rowNames = (presenter: ComparePresenter): string[] => presenter.rows.value.map((row) => row.name)

describe('useToolFigures', () => {
  interface StartedFigures {
    readonly figures: ToolFigures
    readonly tool: { value: Tool | null }
    readonly loads: (readonly string[])[]
  }

  async function startFigures(index: Loaded<DataIndex> | null): Promise<StartedFigures> {
    const indexRef = shallowRef(index)
    const tool = ref<Tool | null>(null)
    const loads: (readonly string[])[] = []
    const figures = runWithVisit(() =>
      useToolFigures({
        index: indexRef,
        tool: () => tool.value,
        headsetsOf: (dataIndex, wanted) => [...headsetsOf(dataIndex, wanted).keys()],
        onLoaded: (headsets) => loads.push(headsets),
      }),
    )
    await flushPromises()
    return { figures, tool, loads }
  }

  it('loads nothing until a tool is chosen', async () => {
    const { figures, loads } = await startFigures(await loadedIndex())
    expect(figures.loadedTool.value).toBeNull()
    expect(loads).toEqual([])
    expect(site.requested).toEqual([])
  })

  it('loads the aggregates of the chosen tool, and the rendered averages of a tool following hmdq', async () => {
    const { figures, tool, loads } = await startFigures(await loadedIndex())
    tool.value = 'vrhp'
    await flushPromises()
    expect(figures.loadedTool.value).toBe('vrhp')
    expect([...figures.aggregates.value.keys()]).toEqual(['bigscreen-beyond-2', 'valve-index', 'htc-vive'])
    expect([...figures.averages.value.keys()]).toEqual(['bigscreen-beyond-2', 'valve-index', 'htc-vive'])
    expect(figures.combined.value.get('valve-index')?.count).toBe(1)
    expect(loads).toEqual([['bigscreen-beyond-2', 'valve-index', 'htc-vive']])
  })

  it('leaves out the rendered averages for WIMFOV', async () => {
    const { figures, tool } = await startFigures(await loadedIndex())
    tool.value = 'wimfov'
    await flushPromises()
    expect(figures.averages.value.size).toBe(0)
    expect(site.requested.filter((path) => path.startsWith('data/rendered/'))).toEqual([])
  })

  it('drops the figures of a tool left while they load', async () => {
    const { figures, tool, loads } = await startFigures(await loadedIndex())
    tool.value = 'vrhp'
    await Promise.resolve()
    tool.value = 'wimfov'
    await flushPromises()
    expect(figures.loadedTool.value).toBe('wimfov')
    expect([...figures.aggregates.value.keys()]).toEqual(['bigscreen-beyond-2'])
    expect(loads).toEqual([['bigscreen-beyond-2']])
  })

  it('keeps a headset whose aggregate cannot be loaded, without combined figures', async () => {
    const { figures, tool } = await startFigures(await loadedIndex())
    tool.value = 'vrhp'
    await flushPromises()
    expect(figures.aggregates.value.get('htc-vive')?.ok).toBe(false)
    expect(figures.combined.value.get('htc-vive')).toBeNull()
  })

  it('waits for an index it can use', async () => {
    const { figures, tool, loads } = await startFigures({ ok: false, error: 'invalid' })
    tool.value = 'vrhp'
    await flushPromises()
    expect(figures.loadedTool.value).toBeNull()
    expect(loads).toEqual([])
  })
})

describe('useComparePresenter', () => {
  it('is not ready until the chosen tool’s figures arrive', async () => {
    const { presenter } = await startPresenter()
    expect(presenter.publishedAnything.value).toBe(true)
    expect(presenter.showsResults.value).toBe(true)
    expect(presenter.ready.value).toBe(false)
    expect(presenter.filterCounts.value).toBeNull()
    visit.compareState.chooseTool('vrhp')
    expect(presenter.ready.value).toBe(false)
    await flushPromises()
    expect(presenter.ready.value).toBe(true)
    expect(rowNames(presenter)).toEqual(['Bigscreen Beyond 2', 'Valve Index', 'HTC Vive'])
    expect(presenter.rows.value.find((row) => row.headset === 'htc-vive')?.figures).toBeNull()
    expect(presenter.rows.value.find((row) => row.headset === 'bigscreen-beyond-2')?.averaged?.headset).toBe('bigscreen-beyond-2')
    expect(presenter.filterCounts.value).toEqual({ matching: 4, total: 4, toolName: 'VR Headset Picker' })
  })

  it('shows nothing published while the index is loading', () => {
    const presenter = runWithVisit(() => useComparePresenter({ index: shallowRef(null), view: () => 'table' }))
    expect(presenter.publishedAnything.value).toBe(false)
    expect(presenter.showsResults.value).toBe(false)
  })

  it('gives a headset with only the visitor’s own measures a row, until they are removed', async () => {
    const { presenter } = await startPresenter()
    const issue = visit.localMeasures.addLocalMeasure({ ...vrhpBeyond, headset: 'meta-quest-2' })
    visit.localMeasures.compareLocalMeasure(issue)
    await flushPromises()
    expect(rowNames(presenter)).toContain('Meta Quest 2')
    expect(presenter.rows.value.find((row) => row.headset === 'meta-quest-2')).toMatchObject({ figures: { count: 0 }, total: 0 })
    expect(presenter.measureRows.value.map((row) => [row.headset, row.issue])).toEqual([['meta-quest-2', issue]])
    expect(presenter.radarSeries.value.map((series) => [series.label, series.dashed])).toEqual([
      ['Meta Quest 2 · no matching measure', undefined],
      ['Meta Quest 2 · you', true],
    ])
    visit.localMeasures.removeLocalMeasure(issue)
    await flushPromises()
    expect(rowNames(presenter)).not.toContain('Meta Quest 2')
    expect(presenter.measureRows.value).toEqual([])
  })

  it('ticks the highest measure of a headset ticked with nothing chosen', async () => {
    const { presenter } = await startPresenter()
    visit.compareState.chooseTool('vrhp')
    await flushPromises()
    visit.compareState.pickHeadset('valve-index')
    await flushPromises()
    expect(presenter.measureRows.value.map((row) => row.issue)).toEqual([4])
    expect(presenter.pickedNames.value).toBe('Valve Index')
    expect(presenter.radarSeries.value.map((series) => series.label)).toEqual(['Valve Index · mean (n=1)', 'Valve Index · widest measure'])
    expect(presenter.radarSeries.value.map((series) => series.seeText)).toEqual(['the mean on the Valve Index', 'the widest measure on the Valve Index'])
  })

  it('picks the two leading headsets when the radar opens with nothing ticked', async () => {
    const { presenter, view } = await startPresenter()
    visit.compareState.chooseTool('vrhp')
    await flushPromises()
    expect(visit.compareState.picks).toEqual([])
    view.value = 'radar'
    await flushPromises()
    expect(visit.compareState.picks.map((pick) => pick.key)).toEqual(['valve-index', 'bigscreen-beyond-2'])
    expect(presenter.headsetChoices.value.map((choice) => [choice.name, choice.slot])).toEqual([
      ['Bigscreen Beyond 2', 2],
      ['HTC Vive', undefined],
      ['Valve Index', 1],
    ])
    expect(presenter.full.value).toBe(false)
  })

  it('picks the leading headsets once a tool loads on the radar', async () => {
    await startPresenter('radar')
    visit.compareState.chooseTool('wimfov')
    await flushPromises()
    expect(visit.compareState.picks.map((pick) => pick.key)).toEqual(['bigscreen-beyond-2'])
  })

  it('opens the first ticked headset’s tab until another is chosen', async () => {
    const { presenter } = await startPresenter()
    visit.compareState.chooseTool('vrhp')
    await flushPromises()
    expect(presenter.openTab.value).toBeNull()
    expect(presenter.tabList.value).toBeUndefined()
    expect(presenter.openSlots.value.size).toBe(0)
    expect(presenter.openFull.value).toBe(false)
    visit.compareState.pickHeadset('bigscreen-beyond-2')
    visit.compareState.pickHeadset('valve-index')
    await flushPromises()
    expect(presenter.tabOptions.value).toEqual([
      { value: 'bigscreen-beyond-2', label: 'Bigscreen Beyond 2' },
      { value: 'valve-index', label: 'Valve Index' },
    ])
    expect(presenter.openTab.value).toBe('bigscreen-beyond-2')
    presenter.chooseTab('valve-index')
    expect(presenter.openTab.value).toBe('valve-index')
    expect(presenter.tabList.value?.headset).toBe('valve-index')
    expect([...presenter.openSlots.value]).toEqual([[4, 2]])
    expect(presenter.shownEntries.value.get('valve-index')?.map((listed) => listed.issue)).toEqual([4])
    presenter.toggleTabMeasure(4)
    expect(visit.compareState.measures.get('valve-index')).toEqual([])
    visit.compareState.toggleHeadset('valve-index')
    expect(presenter.openTab.value).toBe('bigscreen-beyond-2')
  })

  it('toggles nothing while no tab is open', async () => {
    const { presenter } = await startPresenter()
    presenter.toggleTabMeasure(4)
    expect(visit.compareState.measures.size).toBe(0)
  })

  it('ticks the highest of the open tab on request', async () => {
    const { presenter } = await startPresenter()
    visit.compareState.chooseTool('vrhp')
    await flushPromises()
    visit.compareState.pickHeadset('valve-index')
    await flushPromises()
    presenter.toggleTabMeasure(4)
    const list = presenter.tabList.value
    if (list === undefined) throw new Error('no open list')
    expect(presenter.canTickHighest(list)).toBe(true)
    await presenter.tickHighest(list)
    expect(visit.compareState.measures.get('valve-index')?.map((pick) => pick.key)).toEqual(['4'])
  })
})
