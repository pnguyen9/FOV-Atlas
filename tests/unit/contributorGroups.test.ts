import { describe, expect, it } from 'vitest'
import { messages } from './allMessages'
import { contributorColumnsFor, contributorGroupsOf } from '../../src/pages/contributor/contributorGroups'
import type { ContributorEntry } from '../../src/lib/siteData'
import { tools, type Submission } from '../../src/lib/submission'
import { submissionColumnsFor } from '../../src/pages/measures/submissionColumns'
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

    it('names each headset, links its page with the measure ticked, and gives the day and the details', () => {
        const [group] = contributorGroupsOf([entryOf(13, atlasIndex, '2026-11-26T07:05:59Z'), entryOf(11, atlasBeyondTuned)], messages)

        expect(group?.rows.map(({ headset, href, created, toolLink }) => [headset, href, created, toolLink])).toEqual([
            ['Valve Index', '#headset/valve-index/atlas/13', '2026-11-26', null],
            ['Bigscreen Beyond 2', '#headset/bigscreen-beyond-2/atlas/11', null, null],
        ])
        expect(group?.rows.map((row) => row.details.map((detail) => detail.field))).toEqual([['facialInterface'], ['tuningDetails', 'facialInterface']])
    })

    it('gives a measure without free text no details', () => {
        const [group] = contributorGroupsOf([entryOf(13, { ...atlasIndex, facialInterface: '' })], messages)

        expect(group?.rows[0]?.details).toEqual([])
    })

    it('sorts by the headset’s name, each attribute the filters choose by, the IPD, each figure, the rendered source, the day sent and the issue', () => {
        const [group] = contributorGroupsOf([entryOf(13, atlasIndex, '2026-11-26T07:05:59Z'), entryOf(11, atlasBeyondTuned)], messages)
        const [indexRow] = group?.rows ?? []

        if (indexRow === undefined) throw new Error('no row')
        const columns = contributorColumnsFor('atlas', messages)

        expect(columns.map((column) => [column.id, column.words])).toEqual([
            ['headset', true],
            ['eyeDepth', true],
            ['noseBridge', true],
            ['tuning', true],
            ['gaze', true],
            ['background', true],
            ['ipd', false],
            ...indexRow.figures.map((_, figureIndex) => [columns[figureIndex + 7]?.id, false]),
            ['rendered', true],
            ['sent', false],
            ['issue', false],
        ])
        expect(columns.map((column) => column.value(indexRow))).toEqual([
            'Valve Index',
            2,
            1,
            'Stock',
            'Stared ahead',
            'Black',
            65,
            ...indexRow.figures.map((figure) => figure.value),
            'Read while measuring',
            '2026-11-26',
            13,
        ])
        expect(columns.find((column) => column.id === 'sent')?.value({ ...indexRow, created: null })).toBeUndefined()
    })

    it('heads the attribute and rendered columns as a headset page’s list does, for every tool', () => {
        for (const tool of tools) {
            const listLabels = submissionColumnsFor(tool, messages).map((column) => column.label)
            const labels = contributorColumnsFor(tool, messages).map((column) => column.label)

            expect(labels).toEqual(['Headset', ...listLabels.slice(1, -1), 'Sent', 'Issue'])
        }
        expect(contributorColumnsFor('testhmd', messages).map((column) => column.label)).toContain('Gaze')
    })

    it('has no group for a person without measures', () => {
        expect(contributorGroupsOf([], messages)).toEqual([])
    })
})
