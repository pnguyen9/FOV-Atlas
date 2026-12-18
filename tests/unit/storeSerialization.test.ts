import { describe, expect, it } from 'vitest'
import { emptyContributor, emptyLookup, emptyPage } from '../../src/lib/storeSchema'
import { serialize, serializeContributor, serializeLookup, serializePage } from '../../src/lib/storeSerialization'
import { withContributorMeasure, withEntry, withLocation } from '../../src/lib/storeUpdates'
import { atlasSubmission } from './fixtures'

describe('serialize', () => {
    it('indents by two spaces and ends with a newline', () => {
        expect(serialize({ version: 1, headsets: {} })).toBe('{\n  "version": 1,\n  "headsets": {}\n}\n')
    })
})

describe('one record per line', () => {
    const location = { tool: 'atlas', headset: 'valve-index', page: 4 } as const

    it('writes each page entry on its own line, the frame first', () => {
        const page = withEntry(
            withEntry(emptyPage('atlas', 'bigscreen-beyond-2', 2), 7, { author: 'someone', submission: atlasSubmission }),
            8,
            { author: 'other', created: '2026-11-24T09:15:02Z', submission: atlasSubmission },
        )
        const lines = serializePage(page).split('\n')

        expect(lines).toHaveLength(5)
        expect(lines[0]).toBe('{"version":1,"tool":"atlas","headset":"bigscreen-beyond-2","page":2,"entries":{')
        expect(lines[1]).toMatch(/^"7":\{"author":"someone",.*\},$/)
        expect(lines[2]).toMatch(/^"8":\{"author":"other","created":"2026-11-24T09:15:02Z",.*\}$/)
        expect(lines.slice(3)).toEqual(['}}', ''])
    })

    it('writes each issue of a lookup on its own line', () => {
        const lookup = withLocation(withLocation(emptyLookup(2), 2001, location), 2000, location)

        expect(serializeLookup(lookup)).toBe(
            '{"version":1,"lookup":2,"issues":{\n' +
            '"2000":{"tool":"atlas","headset":"valve-index","page":4},\n' +
            '"2001":{"tool":"atlas","headset":"valve-index","page":4}\n' +
            '}}\n',
        )
    })

    it('writes each measure of a contributor on its own line', () => {
        const contributor = withContributorMeasure(emptyContributor('Lens-Fox'), 'Lens-Fox', 3, location)

        expect(serializeContributor(contributor)).toBe(
            '{"version":1,"author":"Lens-Fox","measures":{\n"3":{"tool":"atlas","headset":"valve-index","page":4}\n}}\n',
        )
    })

    it('writes an empty record set on the frame’s line', () => {
        expect(serializePage(emptyPage('atlas', 'valve-index', 0))).toBe('{"version":1,"tool":"atlas","headset":"valve-index","page":0,"entries":{}}\n')
        expect(serializeLookup(emptyLookup(2))).toBe('{"version":1,"lookup":2,"issues":{}}\n')
        expect(serializeContributor(emptyContributor('a'))).toBe('{"version":1,"author":"a","measures":{}}\n')
    })
})
