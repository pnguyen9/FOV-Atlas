import { describe, expect, it } from 'vitest'
import { locationOf, removeIssue, store, storedPages } from '../../src/lib/storeFiles'
import { contributorPath, indexPath, lookupPath } from '../../src/lib/storeLayout'
import { emptyPage, parseContributor } from '../../src/lib/storeSchema'
import { serialize, serializePage } from '../../src/lib/storeSerialization'
import { withEntry } from '../../src/lib/storeUpdates'
import { atlasSubmission } from './fixtures'
import { atlasPage, memoryFiles, valveSubmission, type MemoryFiles } from './actionFixtures'

const atlasLocation = { tool: 'atlas', headset: 'bigscreen-beyond-2', page: 0 }
const valveLocation = { tool: 'testhmd', headset: 'valve-index', page: 0 }

describe('storedPages', () => {
    it('reads every listed page, headset by headset, for every tool or only the one asked for', () => {
        const files = memoryFiles()

        store(files, 1, 'someone', null, atlasSubmission)
        store(files, 2, 'someone', null, valveSubmission)
        const everyTool = storedPages(files)

        expect(everyTool.map(({ tool, headset, pages }) => [tool, headset, pages.length])).toEqual([
            ['atlas', 'bigscreen-beyond-2', 1],
            ['testhmd', 'valve-index', 1],
        ])
        expect(storedPages(files, 'testhmd').map(({ tool }) => tool)).toEqual(['testhmd'])
        expect(storedPages(files, 'vrhp')).toEqual([])
    })
})

describe('locationOf', () => {
    it('finds where an issue is stored, and nothing for one that is not', () => {
        const files = memoryFiles()

        store(files, 42, 'someone', null, atlasSubmission)
        expect(locationOf(files, 42)).toEqual(atlasLocation)
        expect(locationOf(files, 43)).toBeNull()
    })
})

describe('removeIssue', () => {
    it('answers false and writes nothing for an issue that is not stored', () => {
        const files = memoryFiles()

        expect(removeIssue(files, 42)).toBe(false)
        expect(files.contents.size).toBe(0)
    })
})

describe('store and removeIssue', () => {
    const atlasIndex = serialize({ version: 1, headsets: { atlas: { 'bigscreen-beyond-2': { count: 1, pages: 1 } } } })
    const atlasLookup = (page: number): string =>
        serialize({ version: 1, lookup: 0, issues: { 42: { tool: 'atlas', headset: 'bigscreen-beyond-2', page } } })
    const otherIssuePage = serializePage(
        withEntry(emptyPage('atlas', 'bigscreen-beyond-2', 0), 43, { author: 'someone', submission: atlasSubmission }),
    )
    const storing = (files: MemoryFiles): unknown => store(files, 42, 'someone', null, atlasSubmission)
    const removing = (files: MemoryFiles): unknown => removeIssue(files, 42)

    it.each([
        ['a corrupt page', { [indexPath]: atlasIndex, [atlasPage]: '{' }, storing, 'is corrupt'],
        ['a page the index lists but that is missing', { [indexPath]: atlasIndex }, storing, 'is missing'],
        ['a corrupt index', { [indexPath]: '[]' }, storing, 'is corrupt'],
        ['a corrupt issue lookup', { [lookupPath(0)]: '{' }, storing, 'is corrupt'],
        [
            'a lookup pointing outside the data',
            { [lookupPath(0)]: serialize({ version: 1, lookup: 0, issues: { 42: { tool: 'atlas', headset: '../../x', page: 0 } } }) },
            removing,
            'is corrupt',
        ],
        [
            'a lookup pointing to a page without the issue, on removal',
            { [indexPath]: atlasIndex, [atlasPage]: otherIssuePage, [lookupPath(0)]: atlasLookup(0) },
            removing,
            'to a page without it',
        ],
        [
            'a lookup pointing to a page without the issue, on a new version',
            { [indexPath]: atlasIndex, [atlasPage]: otherIssuePage, [lookupPath(0)]: atlasLookup(0) },
            storing,
            'to a page without it',
        ],
        [
            'a lookup pointing past the last page',
            { [indexPath]: atlasIndex, [atlasPage]: otherIssuePage, [lookupPath(0)]: atlasLookup(3) },
            storing,
            'to a page without it',
        ],
        ['a corrupt contributor file', { [contributorPath('someone')]: '{' }, storing, `${contributorPath('someone')} is corrupt`],
    ])('stop on %s', (_description, initial: Record<string, string>, change: (files: MemoryFiles) => unknown, message) => {
        expect(() => change(memoryFiles(initial))).toThrow(message)
    })
})

describe('contributor files', () => {
    const measuresOf = (files: MemoryFiles, login: string): unknown =>
        parseContributor(files.contents.get(contributorPath(login)) ?? '', login)?.measures ?? null

    it('list where each of a person’s measures is stored, following a move to another headset', () => {
        const files = memoryFiles()

        store(files, 42, 'someone', null, atlasSubmission)
        store(files, 43, 'someone', null, atlasSubmission)
        expect(measuresOf(files, 'someone')).toEqual({ 42: atlasLocation, 43: atlasLocation })
        store(files, 42, 'someone', null, valveSubmission)
        expect(measuresOf(files, 'someone')).toEqual({ 42: valveLocation, 43: atlasLocation })
    })

    it('drop a removed measure, and the file with the person’s last one', () => {
        const files = memoryFiles()

        store(files, 42, 'someone', null, atlasSubmission)
        store(files, 43, 'someone', null, atlasSubmission)
        removeIssue(files, 42)
        expect(measuresOf(files, 'someone')).toEqual({ 43: atlasLocation })
        removeIssue(files, 43)
        expect(files.contents.has(contributorPath('someone'))).toBe(false)
    })

    it('move a measure to the new login of an author who renamed their account, on a new version and on removal', () => {
        const files = memoryFiles()

        store(files, 42, 'someone', null, atlasSubmission)
        store(files, 43, 'someone', null, atlasSubmission)
        store(files, 42, 'Renamed', null, atlasSubmission)
        expect(measuresOf(files, 'someone')).toEqual({ 43: atlasLocation })
        expect(measuresOf(files, 'renamed')).toEqual({ 42: atlasLocation })
        store(files, 43, 'Renamed', null, valveSubmission)
        expect(files.contents.has(contributorPath('someone'))).toBe(false)
        removeIssue(files, 43)
        expect(measuresOf(files, 'renamed')).toEqual({ 42: atlasLocation })
    })

    it('keep the file when the login only changes case', () => {
        const files = memoryFiles()

        store(files, 42, 'someone', null, atlasSubmission)
        store(files, 42, 'SomeOne', null, atlasSubmission)
        expect(parseContributor(files.contents.get(contributorPath('someone')) ?? '', 'someone')?.author).toBe('SomeOne')
    })
})
