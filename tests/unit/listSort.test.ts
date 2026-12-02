import { describe, expect, it } from 'vitest'
import { nextSort, sortByValue, sortDirectionOf, sortMarkOf, unsorted, type SortValue } from '../../src/lib/listSort'

const valueOf = (value: SortValue): SortValue => value

describe('sortByValue', () => {
  it('orders figures either way, rows without one last', () => {
    expect(sortByValue([2, undefined, 10, 1], valueOf, true)).toEqual([10, 2, 1, undefined])
    expect(sortByValue([2, undefined, 10, 1], valueOf, false)).toEqual([1, 2, 10, undefined])
    expect(sortByValue([undefined, 3, undefined], valueOf, false)).toEqual([3, undefined, undefined])
  })

  it('orders words alphabetically, not by code point', () => {
    expect(sortByValue(['beta', 'Alpha', 'gamma'], valueOf, false)).toEqual(['Alpha', 'beta', 'gamma'])
    expect(sortByValue(['beta', 'Alpha', 'gamma'], valueOf, true)).toEqual(['gamma', 'beta', 'Alpha'])
  })

  it('keeps equal rows in their order and leaves the input alone', () => {
    const rows = [
      { name: 'first', value: 1 },
      { name: 'second', value: 1 },
    ]
    expect(sortByValue(rows, (row) => row.value, true).map((row) => row.name)).toEqual(['first', 'second'])
    expect(rows.map((row) => row.name)).toEqual(['first', 'second'])
  })
})

describe('nextSort', () => {
  it('starts a column in its own direction and turns it around on a second click', () => {
    const byWidth = nextSort(unsorted, 'width', true)
    expect(byWidth).toEqual({ column: 'width', descending: true })
    expect(nextSort(byWidth, 'width', true)).toEqual({ column: 'width', descending: false })
    expect(nextSort(byWidth, 'name', false)).toEqual({ column: 'name', descending: false })
  })
})

describe('sortDirectionOf and sortMarkOf', () => {
  it('mark only the sorted column, by its direction', () => {
    expect(sortDirectionOf({ column: 'width', descending: true }, 'width')).toBe('descending')
    expect(sortDirectionOf({ column: 'width', descending: false }, 'width')).toBe('ascending')
    expect(sortDirectionOf({ column: 'width', descending: true }, 'name')).toBeUndefined()
    expect(sortMarkOf({ column: 'width', descending: true }, 'width')).toBe(' ▾')
    expect(sortMarkOf({ column: 'width', descending: false }, 'width')).toBe(' ▴')
    expect(sortMarkOf(unsorted, 'width')).toBe('')
  })
})
