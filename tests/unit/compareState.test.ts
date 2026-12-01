import { afterEach, describe, expect, it } from 'vitest'
import {
  chooseTool,
  compareState,
  keepMeasure,
  nextMeasureSlot,
  pickHeadset,
  resetCompareState,
  seriesSlotCount,
  slotOf,
  slotsFull,
  tickMeasureAlone,
  toggleHeadset,
  toggleMeasure,
  togglePick,
  withPick,
} from '../../src/pages/compare/compareState'
import { keptMeasureProblem } from '../../src/pages/compare/keptMeasureWords'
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

describe('kept measure', () => {
  afterEach(resetCompareState)
  it('picks its tool when none is picked, and leaves a chosen tool alone', () => {
    keepMeasure(vrhpBeyond)
    expect(compareState.tool).toBe('vrhp')
    keepMeasure(wimfovBeyond)
    expect(compareState.tool).toBe('vrhp')
    expect(compareState.kept).toEqual(wimfovBeyond)
  })
  it('explains why it can’t be opened', () => {
    expect(keptMeasureProblem('not-base64url')).toBe('The link is damaged: part of it may be missing. (not-base64url)')
    expect(keptMeasureProblem('angle-out-of-range')).toBe('Its values break the rules of a measure. (angle-out-of-range)')
  })
})
