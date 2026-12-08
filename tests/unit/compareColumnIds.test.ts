import { describe, expect, it } from 'vitest'
import { compareColumnIds } from '../../src/lib/compareColumnIds'
import { columnsFor, defaultColumnsFor } from '../../src/pages/compare/columns'
import { tools } from '../../src/lib/submission'

describe('compareColumnIds', () => {
  it('names each column once', () => {
    expect(new Set(compareColumnIds).size).toBe(compareColumnIds.length)
  })
  it('covers every column a tool offers or shows first', () => {
    for (const tool of tools) {
      const offered = [...columnsFor(tool).map((column) => column.id), ...defaultColumnsFor(tool)]
      expect(offered.filter((id) => !compareColumnIds.includes(id))).toEqual([])
    }
  })
})
