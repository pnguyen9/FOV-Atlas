import { describe, expect, it } from 'vitest'
import { formatDegrees, isTotalDegrees, toCenti } from '../../src/lib/degrees'

describe('toCenti', () => {
    it('rounds to whole hundredths of a degree', () => {
        expect(toCenti(42.7)).toBe(4270)
        expect(toCenti(0.1 + 0.2)).toBe(30)
        expect(toCenti(-1.005)).toBe(-100)
    })
})

describe('formatDegrees', () => {
    it('gives one decimal and the unit', () => {
        expect(formatDegrees(42.75)).toBe('42.8°')
        expect(formatDegrees(12, ' %')).toBe('12.0 %')
    })
    it('drops the minus sign from a value that rounds to zero', () => {
        expect(formatDegrees(-0.02)).toBe('0.0°')
        expect(formatDegrees(-0)).toBe('0.0°')
        expect(formatDegrees(-0.05)).toBe('-0.1°')
    })
    it('gives a dash for a figure that does not exist', () => {
        expect(formatDegrees(undefined)).toBe('—')
        expect(formatDegrees(Number.NaN)).toBe('—')
    })
})

describe('isTotalDegrees', () => {
    it('accepts totals from zero up to two radial angles', () => {
        expect([0, 120.5, 360].every(isTotalDegrees)).toBe(true)
    })

    it('rejects negative, too wide and non-finite totals', () => {
        expect([-0.01, 360.01, Number.NaN, Number.POSITIVE_INFINITY].some(isTotalDegrees)).toBe(false)
    })
})
