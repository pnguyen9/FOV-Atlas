import { describe, expect, it } from 'vitest'
import { aggregatePath, contributorPath, dataRootOf, lookupNumberOf, lookupPath, pagePath } from '../../src/lib/storeLayout'

describe('paths', () => {
    it('pages submissions and aggregates them per tool and headset under the published data', () => {
        expect(pagePath('vrhp', 'valve-index', 3)).toBe('public/data/submissions/vrhp/valve-index/3.json')
        expect(aggregatePath('vrhp', 'valve-index')).toBe('public/data/aggregates/vrhp/valve-index.json')
    })

    it('groups issues into lookups of a thousand', () => {
        expect([lookupNumberOf(1), lookupNumberOf(999), lookupNumberOf(1000), lookupNumberOf(123_456)]).toEqual([0, 0, 1, 123])
        expect(lookupPath(123)).toBe('data/issues/123.json')
    })

    it('names a contributor file after the lowercase login, so any spelling finds it', () => {
        expect(contributorPath('Lens-Fox')).toBe('public/data/contributors/lens-fox.json')
    })

    it('names the directory of every path it builds', () => {
        const builtPaths = [pagePath('atlas', 'valve-index', 0), aggregatePath('atlas', 'valve-index'), 'public/data/index.json', contributorPath('Lens-Fox')]

        for (const path of builtPaths) {
            expect(dataRootOf(path)).toBe('public/data')
        }
        expect(dataRootOf(lookupPath(4))).toBe('data/issues')
    })

    it.each([
        'public/data/../secret.json',
        'public/data/a/./b.json',
        '/public/data/index.json',
        'public/database.json',
        'public/data/index.js',
        'public/data/A.json',
        'public/data//index.json',
        'public/data/.json',
        'data/issues/../../package.json',
        'data/issues/../index.json',
        'data/issuesx/1.json',
        'data/issues/1.json/',
        'data/index.json',
        'data/issues/1.txt',
    ])('refuses %s', (path) => {
        expect(dataRootOf(path)).toBeNull()
    })
})
