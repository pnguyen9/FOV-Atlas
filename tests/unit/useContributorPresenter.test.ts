import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { ref, type EffectScope } from 'vue'
import { useContributorPresenter, type ContributorPresenter } from '../../src/pages/contributor/useContributorPresenter'
import type { ContributorColumn } from '../../src/pages/contributor/contributorGroups'
import { serveSite, type ServedSite } from './serveSite'
import { siteFiles } from './siteFixtures'
import { freshVisitState, runInVisit, type VisitState } from './visitState'

let site: ServedSite
let visit: VisitState
let scopes: EffectScope[] = []

beforeEach(() => {
  site = serveSite(siteFiles())
  visit = freshVisitState(site.publishedFiles)
})

afterEach(() => {
  for (const scope of scopes) scope.stop()
  scopes = []
})

async function startPresenter(login = 'amber-kite'): Promise<ContributorPresenter> {
  const { result, scope } = runInVisit(visit, () => useContributorPresenter({ login: () => login }))
  scopes.push(scope)
  await flushPromises()
  return result
}

const issuesByTool = (presenter: ContributorPresenter): [string, number[]][] =>
  presenter.tables.value.map((table) => [table.tool, table.rows.map((row) => row.issue)])

function columnOf(presenter: ContributorPresenter, id: string): ContributorColumn {
  const column = presenter.tables.value[0]?.columns.find((candidate) => candidate.id === id)
  if (column === undefined) throw new Error(`no column ${id}`)
  return column
}

describe('useContributorPresenter', () => {
  it('loads the person’s measures into one table per tool, newest first, under GitHub’s spelling of the login', async () => {
    const presenter = await startPresenter('Amber-Kite')
    expect(presenter.loaded.value?.ok).toBe(true)
    expect(presenter.name.value).toBe('amber-kite')
    expect(presenter.none.value).toBe(false)
    expect(issuesByTool(presenter)).toEqual([
      ['atlas', [13, 11]],
      ['vrhp', [4]],
    ])
    expect(presenter.tables.value.map((table) => table.counts)).toEqual([
      { matching: 2, total: 2, toolName: 'FOV Atlas' },
      { matching: 1, total: 1, toolName: 'VR Headset Picker' },
    ])
    expect(presenter.filtering.value).toBe(false)
    expect(presenter.allHidden.value).toBe(false)
  })

  it('has no tables and says so once a person without measures has loaded', async () => {
    const { result: presenter, scope } = runInVisit(visit, () => useContributorPresenter({ login: () => 'nobody' }))
    scopes.push(scope)
    expect(presenter.loaded.value).toBeNull()
    expect(presenter.none.value).toBe(false)
    expect(presenter.name.value).toBe('nobody')
    await flushPromises()
    expect(presenter.none.value).toBe(true)
    expect(presenter.tables.value).toEqual([])
    expect(presenter.allHidden.value).toBe(false)
  })

  it('loads again when the login changes', async () => {
    const login = ref('amber-kite')
    const { result: presenter, scope } = runInVisit(visit, () => useContributorPresenter({ login: () => login.value }))
    scopes.push(scope)
    await flushPromises()
    login.value = 'fern-moth'
    await flushPromises()
    expect(presenter.name.value).toBe('fern-moth')
    expect(presenter.tables.value.map((table) => table.tool)).toEqual(['atlas', 'testhmd'])
  })

  it('sorts every table by one column, turning it around on a second click, keeping a table lacking it in its own order', async () => {
    const presenter = await startPresenter()
    presenter.sortBy(columnOf(presenter, 'issue'))
    expect(presenter.sort.value).toEqual({ column: 'issue', descending: true })
    expect(issuesByTool(presenter)).toEqual([
      ['atlas', [13, 11]],
      ['vrhp', [4]],
    ])
    presenter.sortBy(columnOf(presenter, 'issue'))
    expect(issuesByTool(presenter)[0]).toEqual(['atlas', [11, 13]])
    presenter.sortBy(columnOf(presenter, 'headset'))
    expect(presenter.sort.value).toEqual({ column: 'headset', descending: false })
    expect(issuesByTool(presenter)[0]).toEqual(['atlas', [11, 13]])
    presenter.sortBy(columnOf(presenter, 'highestOverlap'))
    expect(issuesByTool(presenter)[1]).toEqual(['vrhp', [4]])
    expect(visit.compareState.measureSort).toEqual({ column: null, descending: false })
  })

  it('filters each tool’s table apart, keeping the empty table and counting per tool', async () => {
    const presenter = await startPresenter()
    presenter.filters.value = { ...presenter.filters.value, tuning: ['tuned'] }
    expect(presenter.filtering.value).toBe(true)
    expect(issuesByTool(presenter)).toEqual([
      ['atlas', [11]],
      ['vrhp', []],
    ])
    expect(presenter.tables.value.map((table) => table.counts.matching)).toEqual([1, 0])
    expect(presenter.allHidden.value).toBe(false)
    expect(visit.contributorState.filters.tuning).toEqual(['tuned'])
    expect(visit.compareState.filters.tuning).toEqual([])
  })

  it('tells when the filters hide every measure', async () => {
    const presenter = await startPresenter()
    presenter.filters.value = { ...presenter.filters.value, tuning: ['modded'] }
    expect(presenter.allHidden.value).toBe(true)
    expect(presenter.tables.value).toHaveLength(2)
  })

  it('keeps the filters and order for the visit, so a later visit to the page finds them', async () => {
    const first = await startPresenter()
    first.filters.value = { ...first.filters.value, tuning: ['tuned'] }
    first.sortBy(columnOf(first, 'issue'))
    const later = await startPresenter('fern-moth')
    expect(later.filters.value.tuning).toEqual(['tuned'])
    expect(later.sort.value).toEqual({ column: 'issue', descending: true })
  })
})
