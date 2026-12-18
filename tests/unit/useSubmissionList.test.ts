import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { shallowRef, type EffectScope } from 'vue'
import { messages } from '../../src/i18n/generated/en'
import { useSubmissionList, type SubmissionList } from '../../src/pages/measures/useSubmissionList'
import type { ListedEntry } from '../../src/lib/storeSchema'
import { vrhpBeyond, vrhpBeyondDeepSet, vrhpBeyondThird } from './siteFixtures'
import { freshVisitState, runInVisit, type VisitState } from './visitState'

const entries: readonly ListedEntry[] = [
    { issue: 12, entry: { author: 'nova-wren', submission: vrhpBeyondThird } },
    { issue: 5, entry: { author: 'quiet-owl', submission: vrhpBeyondDeepSet } },
    { issue: 3, entry: { author: 'lens-fox', submission: vrhpBeyond } },
]

let visit: VisitState
let scopes: EffectScope[] = []

beforeEach(() => {
    visit = freshVisitState()
})

afterEach(() => {
    for (const scope of scopes) scope.stop()
    scopes = []
})

interface Started {
    readonly list: SubmissionList
    readonly slots: { value: ReadonlyMap<number, number> }
    readonly full: { value: boolean }
    /** Each issue the list asked to toggle, in order. */
    readonly toggled: number[]
}

function startList(): Started {
    const slots = shallowRef<ReadonlyMap<number, number>>(new Map())
    const full = shallowRef(false)
    const toggled: number[] = []
    const { result, scope } = runInVisit(visit, () =>
        useSubmissionList({
            tool: () => 'vrhp',
            entries: () => entries,
            slots: () => slots.value,
            full: () => full.value,
            toggle: (issue) => {
                toggled.push(issue)
            },
        }),)

    scopes.push(scope)
    return { list: result, slots, full, toggled }
}

const issuesOf = (list: SubmissionList): number[] => list.sortedRows.value.map((row) => row.issue)

describe('useSubmissionList', () => {
    it('keeps the list’s order until a header is clicked, then sorts by it for every list', () => {
        const { list } = startList()
        const columnOf = (id: string): (typeof list.headerColumns.value)[number] => {
            const column = list.headerColumns.value.find((candidate) => candidate.id === id)

            if (column === undefined) throw new Error(`no column ${id}`)
            return column
        }

        expect(issuesOf(list)).toEqual([12, 5, 3])
        list.sortBy(columnOf('sender'))
        expect(visit.compareState.measureSort).toEqual({ column: 'sender', descending: false })
        expect(list.sort.value).toEqual({ column: 'sender', descending: false })
        expect(issuesOf(list)).toEqual([3, 12, 5])
    })

    it('ticks every row from the top with none ticked, and unticks the ticked ones otherwise', () => {
        const { list, slots, toggled } = startList()

        expect(list.tickAll.value).toEqual({ checked: false, indeterminate: false, disabled: false, label: messages.measureList.tickAll })
        list.toggleAll()
        expect(toggled).toEqual([12, 5, 3])
        toggled.length = 0
        slots.value = new Map([[5, 2]])
        expect(list.tickAll.value).toEqual({ checked: false, indeterminate: true, disabled: false, label: messages.measureList.untickAll })
        list.toggleAll()
        expect(toggled).toEqual([5])
        slots.value = new Map([[12, 1], [5, 2], [3, 3]])
        expect(list.tickAll.value).toMatchObject({ checked: true, indeterminate: false })
    })

    it('can’t tick all once every colour is taken, and can still untick', () => {
        const { list, slots, full } = startList()

        full.value = true
        expect(list.tickAll.value.disabled).toBe(true)
        slots.value = new Map([[5, 2]])
        expect(list.tickAll.value.disabled).toBe(false)
    })

    it('names the measure each tick box shows, the visitor’s own as theirs', () => {
        const { list } = startList()

        expect(list.showLabelOf({ local: true })).toBe('Show your measure on the radar')
        expect(list.showLabelOf({ local: false, sender: 'quiet-owl', issue: 5 })).toBe('Show the measure sent by quiet-owl in issue 5 on the radar')
    })
})
