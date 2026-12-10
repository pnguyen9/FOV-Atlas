import { describe, expect, it } from 'vitest'
import { cornerMaskReportOf, renderedFrameOf } from '../../src/lib/ceiling'
import { atlasBeyond, vrhpBeyond, wimfovBeyond } from './siteFixtures'

describe('renderedFrameOf', () => {
    it('takes the edges read while measuring', () => {
        expect(renderedFrameOf(atlasBeyond)).toEqual({
            left: { left: 55, right: 42, up: 44.2, down: 54 },
            right: { left: 42, right: 55, up: 44.2, down: 54 },
            turn: 0,
        })
    })
    it('has none for a link’s totals or a tool without a report', () => {
        expect(renderedFrameOf(vrhpBeyond)).toBeUndefined()
        expect(renderedFrameOf(wimfovBeyond)).toBeUndefined()
    })
})

describe('cornerMaskReportOf', () => {
    it('says what is known of the corner mask, never asking', () => {
        expect(cornerMaskReportOf(atlasBeyond)).toBe('detected')
        expect(cornerMaskReportOf({ ...atlasBeyond, cornerMask: 'unknown' })).toBe('not-reported')
        expect(cornerMaskReportOf(vrhpBeyond)).toBe('unknown')
    })
})
