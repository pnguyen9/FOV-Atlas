// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { h } from 'vue'
import { mount } from '@vue/test-utils'
import {
  compareStateKey,
  createCompareState,
  provideCompareState,
  seriesSlotCount,
  slotOf,
  togglePick,
  useCompareState,
  withPick,
  type CompareState,
} from '../../src/state/compareState'
import {
  createLocalMeasures,
  isLocalIssue,
  measureNamingOf,
  provideLocalMeasures,
  useLocalMeasures,
  type LocalMeasures,
} from '../../src/state/localMeasures'
import { defaultColumnsFor } from '../../src/pages/compare/columns'
import { emptyIndex } from '../../src/lib/submissionStore'
import { savedMeasureProblem } from '../../src/pages/addMeasure/savedMeasureWords'
import { vrhpBeyond, wimfovBeyond } from './siteFixtures'

let compareState: CompareState
let localMeasures: LocalMeasures
beforeEach(() => {
  compareState = createCompareState({ defaultColumnsFor })
  localMeasures = createLocalMeasures(compareState)
})

describe('picks', () => {
  it('gives each pick the lowest free colour and keeps it', () => {
    const picks = withPick(withPick(withPick([], 'first'), 'second'), 'third')
    const withoutSecond = togglePick(picks, 'second')
    expect(slotOf(withoutSecond, 'third')).toBe(3)
    expect(slotOf(withPick(withoutSecond, 'fourth'), 'fourth')).toBe(2)
  })
  it('starts from the given slot and stops when every colour is taken', () => {
    const fromTwo = withPick([], 'measure', 2)
    expect(slotOf(fromTwo, 'measure')).toBe(2)
    const full = Array.from({ length: seriesSlotCount }, (_, pickIndex) => `pick-${String(pickIndex)}`).reduce(
      (picks, key) => withPick(picks, key),
      withPick([], 'zero').slice(0, 0),
    )
    expect(full).toHaveLength(seriesSlotCount)
    expect(withPick(full, 'one-more')).toEqual(full)
  })
})

describe('headsets and their measures', () => {
  const slotsOf = (headset: string): number[] => (compareState.measures.get(headset) ?? []).map((pick) => pick.slot)

  it('gives a headset’s first measure its colour, and further ones colours no headset holds', () => {
    compareState.pickHeadset('first')
    compareState.pickHeadset('second')
    compareState.pickHeadset('first')
    expect(compareState.picks).toEqual([
      { key: 'first', slot: 1 },
      { key: 'second', slot: 2 },
    ])
    compareState.toggleMeasure('first', 10)
    compareState.toggleMeasure('first', 11)
    expect(slotsOf('first')).toEqual([1, 3])
    compareState.toggleMeasure('first', 10)
    expect(compareState.nextMeasureSlot('first')).toBe(1)
    compareState.pickHeadset('third')
    expect(slotOf(compareState.picks, 'third')).toBe(4)
    compareState.tickMeasureAlone('first', 12)
    expect(compareState.measures.get('first')).toEqual([{ key: '12', slot: 1 }])
    compareState.tickMeasureAlone('unticked', 12)
    expect(compareState.measures.has('unticked')).toBe(false)
    compareState.toggleHeadset('first')
    expect(compareState.measures.has('first')).toBe(false)
    expect(compareState.picks.map((pick) => pick.key)).toEqual(['second', 'third'])
    compareState.toggleHeadset('first')
    expect(slotOf(compareState.picks, 'first')).toBe(1)
  })

  it('stops when every colour is taken', () => {
    for (let headsetIndex = 0; headsetIndex < seriesSlotCount - 1; headsetIndex += 1) compareState.pickHeadset(`headset-${String(headsetIndex)}`)
    compareState.toggleMeasure('headset-0', 1)
    compareState.toggleMeasure('headset-0', 2)
    expect(compareState.slotsFull()).toBe(true)
    compareState.pickHeadset('one-more')
    expect(compareState.picks).toHaveLength(seriesSlotCount - 1)
    expect(compareState.nextMeasureSlot('headset-0')).toBeUndefined()
    compareState.toggleMeasure('headset-0', 3)
    expect(slotsOf('headset-0')).toEqual([1, seriesSlotCount])
  })

  it('drops the measures only when the tool changes', () => {
    compareState.chooseTool('vrhp')
    compareState.pickHeadset('first')
    compareState.toggleMeasure('first', 10)
    compareState.chooseTool('vrhp')
    expect(compareState.measures.size).toBe(1)
    compareState.chooseTool('atlas')
    expect(compareState.measures.size).toBe(0)
  })
})

describe('tickMeasureBeside', () => {
  it('leaves the headset colour free before its list loads, and adds beside chosen measures after', () => {
    compareState.pickHeadset('first')
    compareState.tickMeasureBeside('first', -1)
    expect(compareState.measures.get('first')).toEqual([{ key: '-1', slot: 2 }])
    compareState.tickMeasureBeside('first', -1)
    expect(compareState.measures.get('first')).toHaveLength(1)
    compareState.tickMeasureBeside('first', 10)
    expect(compareState.measures.get('first')).toEqual([{ key: '-1', slot: 2 }, { key: '10', slot: 1 }])
  })
  it('does nothing once every colour is taken', () => {
    for (let headsetIndex = 0; headsetIndex < seriesSlotCount; headsetIndex += 1) compareState.pickHeadset(`headset-${String(headsetIndex)}`)
    compareState.tickMeasureBeside('headset-0', -1)
    expect(compareState.measures.get('headset-0')).toBeUndefined()
  })
})

describe('local measures', () => {
  it('lists them newest first under their own tool and headset only, sent by "you"', () => {
    expect(localMeasures.hasLocalMeasures()).toBe(false)
    const first = localMeasures.addLocalMeasure(vrhpBeyond)
    const second = localMeasures.addLocalMeasure(vrhpBeyond)
    localMeasures.addLocalMeasure(wimfovBeyond)
    expect([isLocalIssue(first), isLocalIssue(12)]).toEqual([true, false])
    expect(localMeasures.localEntriesOf('vrhp', vrhpBeyond.headset).map((listed) => listed.issue)).toEqual([second, first])
    expect(localMeasures.localEntriesOf('atlas', vrhpBeyond.headset)).toEqual([])
    expect(localMeasures.localHeadsetsOf('wimfov')).toEqual(new Set([wimfovBeyond.headset]))
    const [listed] = localMeasures.localEntriesOf('vrhp', vrhpBeyond.headset)
    if (listed === undefined) throw new Error('not listed')
    expect(measureNamingOf(listed)).toEqual({ local: true, sender: 'you', issue: null, phrase: 'your measure', ariaName: 'your measure' })
    expect(measureNamingOf({ issue: 4, entry: { author: 'quiet-owl', submission: vrhpBeyond } })).toEqual({
      local: false,
      sender: 'quiet-owl',
      issue: 4,
      phrase: 'the measure quiet-owl sent in issue #4',
      ariaName: 'the measure sent by quiet-owl in issue 4',
    })
    const published = { ...emptyIndex(), headsets: { vrhp: { 'valve-index': { count: 1, pages: 1 } } } }
    expect(localMeasures.measuredHeadsetsOf(published, 'vrhp')).toEqual(new Set(['valve-index', vrhpBeyond.headset]))
    expect(localMeasures.measuredHeadsetsOf(published, 'atlas')).toEqual(new Set())
    expect(localMeasures.hasLocalMeasures()).toBe(true)
  })
  it('sets Compare to show one beside the highest, and drops its tick when removed', () => {
    const issue = localMeasures.addLocalMeasure(vrhpBeyond)
    localMeasures.compareLocalMeasure(issue)
    expect(compareState.tool).toBe('vrhp')
    expect(slotOf(compareState.picks, vrhpBeyond.headset)).toBe(1)
    expect(compareState.measures.get(vrhpBeyond.headset)).toEqual([{ key: String(issue), slot: 2 }])
    localMeasures.removeLocalMeasure(issue)
    expect(compareState.measures.get(vrhpBeyond.headset)).toEqual([])
    expect(localMeasures.hasLocalMeasures()).toBe(false)
    localMeasures.removeLocalMeasure(issue)
    localMeasures.compareLocalMeasure(issue)
    expect(compareState.picks).toHaveLength(1)
  })
  it('removes one with no tick on Compare, and leaves Compare alone when no colour is left', () => {
    const issue = localMeasures.addLocalMeasure(vrhpBeyond)
    localMeasures.removeLocalMeasure(issue)
    expect(compareState.measures.size).toBe(0)
    for (let headsetIndex = 0; headsetIndex < seriesSlotCount; headsetIndex += 1) compareState.pickHeadset(`headset-${String(headsetIndex)}`)
    localMeasures.compareLocalMeasure(localMeasures.addLocalMeasure(vrhpBeyond))
    expect(compareState.measures.size).toBe(0)
  })
  it('explains why a saved measure can’t be opened', () => {
    expect(savedMeasureProblem('not-base64url')).toBe('The link is damaged: part of it may be missing. (not-base64url)')
    expect(savedMeasureProblem('angle-out-of-range')).toBe('Its values break the rules of a measure. (angle-out-of-range)')
  })
})

describe('providing the state', () => {
  /** A component that calls `read` while it sets up, as a consumer of the state does. */
  const readerOf = (read: () => void) => ({
    setup: () => {
      read()
      return () => null
    },
  })

  it('gives each visit its own state', () => {
    const other = createCompareState({ defaultColumnsFor })
    compareState.pickHeadset('first')
    localMeasures.addLocalMeasure(vrhpBeyond)
    expect(other.picks).toEqual([])
    expect(createLocalMeasures(other).hasLocalMeasures()).toBe(false)
  })

  it('reaches the components below the one that provides it', () => {
    let seen: { compare: CompareState; local: LocalMeasures } | undefined
    const reader = readerOf(() => {
      seen = { compare: useCompareState(), local: useLocalMeasures() }
    })
    mount({
      setup: () => {
        provideCompareState(compareState)
        provideLocalMeasures(localMeasures)
        return () => h(reader)
      },
    })
    expect(seen?.compare).toBe(compareState)
    expect(seen?.local).toBe(localMeasures)
  })

  it('throws when nothing provides it', () => {
    expect(() => mount(readerOf(useCompareState))).toThrow('No compare state was provided')
    const onlyCompare = { global: { provide: { [compareStateKey as symbol]: compareState } } }
    expect(() => mount(readerOf(useLocalMeasures), onlyCompare)).toThrow('No local measures were provided')
  })
})
