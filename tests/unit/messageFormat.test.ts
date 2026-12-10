import { describe, expect, it } from 'vitest'
import { plural, select } from '../../src/i18n/messageFormat'

describe('select', () => {
    it('picks the branch of the value, or the other words', () => {
        const branches = [['left', 'left eye'], ['right', 'right eye']] as const

        expect(select('right', branches, 'an eye')).toBe('right eye')
        expect(select('both', branches, 'an eye')).toBe('an eye')
    })
})

describe('plural', () => {
    const rules = new Intl.PluralRules('en')
    const branches = [['=0', 'no files'], ['one', 'one file']] as const

    it('prefers an exact number, then the plural category, then the other words', () => {
        expect(plural(rules, 0, branches, 'files')).toBe('no files')
        expect(plural(rules, 1, branches, 'files')).toBe('one file')
        expect(plural(rules, 2, branches, 'files')).toBe('files')
    })

    it('reads ordinal categories with ordinal rules', () => {
        const ordinal = new Intl.PluralRules('en', { type: 'ordinal' })
        const suffixes = [['one', 'st'], ['two', 'nd'], ['few', 'rd']] as const

        expect([1, 2, 3, 4, 11, 22].map((value) => plural(ordinal, value, suffixes, 'th'))).toEqual(['st', 'nd', 'rd', 'th', 'th', 'nd'])
    })
})
