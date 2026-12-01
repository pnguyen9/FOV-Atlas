import { afterEach, describe, expect, it } from 'vitest'
import {
  chooseTool,
  compareState,
  nextMeasureSlot,
  pickHeadset,
  resetCompareState,
  seriesSlotCount,
  slotOf,
  slotsFull,
  tickMeasureAlone,
  tickMeasureBeside,
  toggleHeadset,
  toggleMeasure,
  togglePick,
  withPick,
} from '../../src/pages/compare/compareState'
import {
  addLocalMeasure,
  clearLocalMeasures,
  compareLocalMeasure,
  hasLocalMeasures,
  isLocalIssue,
  localEntriesOf,
  localHeadsetsOf,
  measuredHeadsetsOf,
  measureNamingOf,
  removeLocalMeasure,
} from '../../src/pages/measures/localMeasures'
import { emptyIndex } from '../../src/lib/submissionStore'
import { savedMeasureProblem } from '../../src/pages/addMeasure/savedMeasureWords'
import { vrhpBeyond, wimfovBeyond } from './siteFixtures'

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
  afterEach(resetCompareState)
  const slotsOf = (headset: string): number[] => (compareState.measures.get(headset) ?? []).map((pick) => pick.slot)

  it('gives a headset’s first measure its colour, and further ones colours no headset holds', () => {
    pickHeadset('first')
    pickHeadset('second')
    pickHeadset('first')
    expect(compareState.picks).toEqual([
      { key: 'first', slot: 1 },
      { key: 'second', slot: 2 },
    ])
    toggleMeasure('first', 10)
    toggleMeasure('first', 11)
    expect(slotsOf('first')).toEqual([1, 3])
    toggleMeasure('first', 10)
    expect(nextMeasureSlot('first')).toBe(1)
    pickHeadset('third')
    expect(slotOf(compareState.picks, 'third')).toBe(4)
    tickMeasureAlone('first', 12)
    expect(compareState.measures.get('first')).toEqual([{ key: '12', slot: 1 }])
    tickMeasureAlone('unticked', 12)
    expect(compareState.measures.has('unticked')).toBe(false)
    toggleHeadset('first')
    expect(compareState.measures.has('first')).toBe(false)
    expect(compareState.picks.map((pick) => pick.key)).toEqual(['second', 'third'])
    toggleHeadset('first')
    expect(slotOf(compareState.picks, 'first')).toBe(1)
  })

  it('stops when every colour is taken', () => {
    for (let headsetIndex = 0; headsetIndex < seriesSlotCount - 1; headsetIndex += 1) pickHeadset(`headset-${String(headsetIndex)}`)
    toggleMeasure('headset-0', 1)
    toggleMeasure('headset-0', 2)
    expect(slotsFull()).toBe(true)
    pickHeadset('one-more')
    expect(compareState.picks).toHaveLength(seriesSlotCount - 1)
    expect(nextMeasureSlot('headset-0')).toBeUndefined()
    toggleMeasure('headset-0', 3)
    expect(slotsOf('headset-0')).toEqual([1, seriesSlotCount])
  })

  it('drops the measures only when the tool changes', () => {
    chooseTool('vrhp')
    pickHeadset('first')
    toggleMeasure('first', 10)
    chooseTool('vrhp')
    expect(compareState.measures.size).toBe(1)
    chooseTool('atlas')
    expect(compareState.measures.size).toBe(0)
  })
})

describe('tickMeasureBeside', () => {
  afterEach(resetCompareState)
  it('leaves the headset colour free before its list loads, and adds beside chosen measures after', () => {
    pickHeadset('first')
    tickMeasureBeside('first', -1)
    expect(compareState.measures.get('first')).toEqual([{ key: '-1', slot: 2 }])
    tickMeasureBeside('first', -1)
    expect(compareState.measures.get('first')).toHaveLength(1)
    tickMeasureBeside('first', 10)
    expect(compareState.measures.get('first')).toEqual([{ key: '-1', slot: 2 }, { key: '10', slot: 1 }])
  })
  it('does nothing once every colour is taken', () => {
    for (let headsetIndex = 0; headsetIndex < seriesSlotCount; headsetIndex += 1) pickHeadset(`headset-${String(headsetIndex)}`)
    tickMeasureBeside('headset-0', -1)
    expect(compareState.measures.get('headset-0')).toBeUndefined()
  })
})

describe('local measures', () => {
  afterEach(() => {
    clearLocalMeasures()
    resetCompareState()
  })
  it('lists them newest first under their own tool and headset only, sent by "you"', () => {
    expect(hasLocalMeasures()).toBe(false)
    const first = addLocalMeasure(vrhpBeyond)
    const second = addLocalMeasure(vrhpBeyond)
    addLocalMeasure(wimfovBeyond)
    expect([isLocalIssue(first), isLocalIssue(12)]).toEqual([true, false])
    expect(localEntriesOf('vrhp', vrhpBeyond.headset).map((listed) => listed.issue)).toEqual([second, first])
    expect(localEntriesOf('atlas', vrhpBeyond.headset)).toEqual([])
    expect(localHeadsetsOf('wimfov')).toEqual(new Set([wimfovBeyond.headset]))
    const [listed] = localEntriesOf('vrhp', vrhpBeyond.headset)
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
    expect(measuredHeadsetsOf(published, 'vrhp')).toEqual(new Set(['valve-index', vrhpBeyond.headset]))
    expect(measuredHeadsetsOf(published, 'atlas')).toEqual(new Set())
    expect(hasLocalMeasures()).toBe(true)
  })
  it('sets Compare to show one beside the highest, and drops its tick when removed', () => {
    const issue = addLocalMeasure(vrhpBeyond)
    compareLocalMeasure(issue)
    expect(compareState.tool).toBe('vrhp')
    expect(slotOf(compareState.picks, vrhpBeyond.headset)).toBe(1)
    expect(compareState.measures.get(vrhpBeyond.headset)).toEqual([{ key: String(issue), slot: 2 }])
    removeLocalMeasure(issue)
    expect(compareState.measures.get(vrhpBeyond.headset)).toEqual([])
    expect(hasLocalMeasures()).toBe(false)
    removeLocalMeasure(issue)
    compareLocalMeasure(issue)
    expect(compareState.picks).toHaveLength(1)
  })
  it('removes one with no tick on Compare, and leaves Compare alone when no colour is left', () => {
    const issue = addLocalMeasure(vrhpBeyond)
    removeLocalMeasure(issue)
    expect(compareState.measures.size).toBe(0)
    for (let headsetIndex = 0; headsetIndex < seriesSlotCount; headsetIndex += 1) pickHeadset(`headset-${String(headsetIndex)}`)
    compareLocalMeasure(addLocalMeasure(vrhpBeyond))
    expect(compareState.measures.size).toBe(0)
  })
  it('explains why a saved measure can’t be opened', () => {
    expect(savedMeasureProblem('not-base64url')).toBe('The link is damaged: part of it may be missing. (not-base64url)')
    expect(savedMeasureProblem('angle-out-of-range')).toBe('Its values break the rules of a measure. (angle-out-of-range)')
  })
})
