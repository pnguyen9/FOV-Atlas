import { describe, expect, it } from 'vitest'
import { messages } from '../../src/i18n/generated/en'
import { contributorColumnsFor, contributorGroupsOf } from '../../src/pages/contributor/contributorGroups'
import type { ContributorEntry } from '../../src/lib/siteData'
import type { Submission } from '../../src/lib/submission'
import { atlasBeyondTuned, atlasIndex, vrhpIndex } from './siteFixtures'

const entryOf = (issue: number, submission: Submission, created?: string): ContributorEntry => ({
  issue,
  tool: submission.tool,
  headset: submission.headset,
  entry: created === undefined ? { author: 'amber-kite', submission } : { author: 'amber-kite', created, submission },
})

describe('contributorGroupsOf', () => {
  it('groups the measures by tool in the site’s order, leaving out tools without any', () => {
    const groups = contributorGroupsOf([entryOf(4, vrhpIndex), entryOf(13, atlasIndex), entryOf(11, atlasBeyondTuned)], messages)
    expect(groups.map((group) => [group.tool, group.rows.map((row) => row.issue)])).toEqual([
      ['atlas', [13, 11]],
      ['vrhp', [4]],
    ])
    expect(groups[1]?.columns.map((column) => column.label)).toContain('Width L / R')
  })

  it('names each headset, links its page with the measure ticked, and words the tuning and day', () => {
    const [group] = contributorGroupsOf([entryOf(13, atlasIndex, '2026-11-26T07:05:59Z'), entryOf(11, atlasBeyondTuned)], messages)
    expect(group?.rows.map(({ headset, href, tuning, created, toolLink }) => [headset, href, tuning, created, toolLink])).toEqual([
      ['Valve Index', '#headset/valve-index/atlas/13', 'Stock', '2026-11-26', null],
      ['Bigscreen Beyond 2', '#headset/bigscreen-beyond-2/atlas/11', 'Driver tuned', null, null],
    ])
  })

  it('sorts by the headset’s name, each figure, the tuning, the day sent and the issue', () => {
    const [group] = contributorGroupsOf([entryOf(13, atlasIndex, '2026-11-26T07:05:59Z'), entryOf(11, atlasBeyondTuned)], messages)
    const [indexRow] = group?.rows ?? []
    if (indexRow === undefined) throw new Error('no row')
    const columns = contributorColumnsFor('atlas', messages)
    expect(columns.map((column) => [column.id, column.words])).toEqual([
      ['headset', true],
      ...indexRow.figures.map((_, figureIndex) => [columns[figureIndex + 1]?.id, false]),
      ['tuning', true],
      ['sent', false],
      ['issue', false],
    ])
    expect(columns.map((column) => column.value(indexRow))).toEqual(['Valve Index', ...indexRow.figures.map((figure) => figure.value), 'Stock', '2026-11-26', 13])
    expect(columns.find((column) => column.id === 'sent')?.value({ ...indexRow, created: null })).toBeUndefined()
  })

  it('has no group for a person without measures', () => {
    expect(contributorGroupsOf([], messages)).toEqual([])
  })
})
