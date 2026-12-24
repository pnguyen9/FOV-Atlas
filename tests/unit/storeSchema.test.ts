import { describe, expect, it } from 'vitest'
import {
    cellKey,
    cellKeyParts,
    emptyContributor,
    emptyIndex,
    emptyLookup,
    emptyPage,
    headsetsOf,
    isIssueTimestamp,
    issueDateOf,
    maximumContributorMeasures,
    parseContributor,
    parseIndex,
    parseLookup,
    parsePage,
    tuningOf,
} from '../../src/lib/storeSchema'
import { entriesPerPage } from '../../src/lib/storeLayout'
import { serialize, serializeContributor, serializeLookup, serializePage } from '../../src/lib/storeSerialization'
import { withContributorMeasure, withEntry, withLocation, withRendered, withSummary } from '../../src/lib/storeUpdates'
import type { Submission } from '../../src/lib/submission'
import { atlasSubmission, testHmdSubmission } from './fixtures'

const tuned = (physicallyModded: boolean, driverTuned: boolean): Submission => ({
    ...atlasSubmission,
    tuning: { ...atlasSubmission.tuning, physicallyModded, driverTuned },
})

describe('cellKey', () => {
    it.each([
        ['stock', false, false],
        ['modded', true, false],
        ['tuned', false, true],
        ['both', true, true],
    ])('names the tuning %s', (expected, modded, driverTuned) => {
        expect(tuningOf(tuned(modded, driverTuned))).toBe(expected)
    })

    it('joins the face fit, tuning and gaze', () => {
        expect(cellKey(atlasSubmission)).toBe('in-between|low|tuned|fixed|black')
    })

    it('splits a key back into its parts', () => {
        expect(cellKeyParts(cellKey(atlasSubmission))).toEqual({
            eyeDepth: 'in-between',
            noseBridge: 'low',
            tuning: 'tuned',
            gaze: 'fixed',
            background: 'black',
        })
    })

    it.each([
        ['too few parts', 'in-between|low|tuned'],
        ['too many parts', 'in-between|low|tuned|fixed|black|more'],
        ['an unknown background', 'in-between|low|tuned|fixed|white'],
        ['an unknown eye depth', 'sunken|low|tuned|fixed|black'],
        ['an unknown nose bridge', 'in-between|flat|tuned|fixed|black'],
        ['an unknown tuning', 'in-between|low|overclocked|fixed|black'],
        ['an unknown gaze', 'in-between|low|tuned|sideways'],
    ])('refuses a key with %s', (_description, key) => {
        expect(cellKeyParts(key)).toBeNull()
    })
})

describe('headsetsOf', () => {
    it('lists a tool’s headsets, none for a tool without measures', () => {
        const index = withSummary(emptyIndex(), 'atlas', 'bigscreen-beyond-2', { count: 1, pages: 1 })

        expect([...headsetsOf(index, 'atlas')]).toEqual([['bigscreen-beyond-2', { count: 1, pages: 1 }]])
        expect(headsetsOf(emptyIndex(), 'vrhp').size).toBe(0)
    })
})

describe('parsePage', () => {
    const page = withEntry(emptyPage('atlas', 'bigscreen-beyond-2', 2), 7, { author: 'someone', submission: atlasSubmission })
    const json = (value: unknown): string => JSON.stringify(value)
    const full = Array.from({ length: entriesPerPage + 1 }, (_, entryIndex) => entryIndex + 1).reduce(
        (current, issue) => withEntry(current, issue, { author: 'someone', submission: atlasSubmission }),
        page,
    )

    it('reads a page it wrote', () => {
        const second = withEntry(page, 8, { author: 'other', submission: atlasSubmission })

        expect(parsePage(serializePage(second), 'atlas', 'bigscreen-beyond-2', 2)).toEqual(second)
    })

    it('reads an entry with the day its issue was opened', () => {
        const dated = withEntry(page, 8, { author: 'other', created: '2026-11-24T09:15:02Z', submission: atlasSubmission })

        expect(parsePage(serializePage(dated), 'atlas', 'bigscreen-beyond-2', 2)).toEqual(dated)
    })

    it('reads an empty page it wrote', () => {
        const empty = emptyPage('atlas', 'bigscreen-beyond-2', 0)

        expect(parsePage(serializePage(empty), 'atlas', 'bigscreen-beyond-2', 0)).toEqual(empty)
    })

    it.each([
        ['broken JSON', '{'],
        ['null', 'null'],
        ['another version', json({ ...page, version: 2 })],
        ['another tool', json({ ...page, tool: 'vrhp' })],
        ['another headset', json({ ...page, headset: 'valve-index' })],
        ['another page number', json({ ...page, page: 3 })],
        ['entries that are not an object', json({ ...page, entries: null })],
        ['entries in a list', json({ ...page, entries: [] })],
        ['more entries than a page holds', json(full)],
        ['a key that is not an issue number', json({ ...page, entries: { '07': page.entries['7'] } })],
        ['an entry that is null', json({ ...page, entries: { 7: null } })],
        ['an entry without author', json({ ...page, entries: { 7: { submission: atlasSubmission } } })],
        [
            'an entry with a creation date that is not a string',
            json({ ...page, entries: { 7: { author: 'someone', created: 1, submission: atlasSubmission } } }),
        ],
        [
            'an entry with a creation date that is not a timestamp',
            json({ ...page, entries: { 7: { author: 'someone', created: '2026-11-24', submission: atlasSubmission } } }),
        ],
        ['an entry without submission', json({ ...page, entries: { 7: { author: 'someone' } } })],
        ['an entry of another tool', json({ ...page, entries: { 7: { author: 'someone', submission: testHmdSubmission } } })],
        ['an entry of another headset', json({ ...page, entries: { 7: { author: 'someone', submission: { ...atlasSubmission, headset: 'x' } } } })],
    ])('rejects %s', (_description, text) => {
        expect(parsePage(text, 'atlas', 'bigscreen-beyond-2', 2)).toBeNull()
    })
})

describe('isIssueTimestamp', () => {
    it('accepts a UTC timestamp to the second', () => {
        expect(isIssueTimestamp('2026-11-24T09:15:02Z')).toBe(true)
        expect(isIssueTimestamp('2024-02-29T23:59:59Z')).toBe(true)
    })

    it.each([
        ['a number', 1_764_000_000],
        ['null', null],
        ['a date alone', '2026-11-24'],
        ['milliseconds', '2026-11-24T09:15:02.000Z'],
        ['an offset', '2026-11-24T09:15:02+01:00'],
        ['surrounding text', ' 2026-11-24T09:15:02Z'],
        ['a day that does not exist', '2026-02-30T09:15:02Z'],
        ['an hour out of range', '2026-11-24T24:15:02Z'],
    ])('rejects %s', (_description, value) => {
        expect(isIssueTimestamp(value)).toBe(false)
    })

    it('gives the day of a timestamp', () => {
        expect(issueDateOf('2026-11-24T09:15:02Z')).toBe('2026-11-24')
    })
})

describe('parseLookup', () => {
    const location = { tool: 'atlas', headset: 'valve-index', page: 0 } as const
    const lookup = withLocation(withLocation(emptyLookup(2), 2001, location), 2000, { ...location, page: 4 })
    const json = (issues: unknown, lookupNumber = 2): string => JSON.stringify({ version: 1, lookup: lookupNumber, issues })

    it('reads a lookup it wrote', () => {
        expect(parseLookup(serializeLookup(lookup), 2)).toEqual(lookup)
        expect(parseLookup(serializeLookup(emptyLookup(2)), 2)).toEqual(emptyLookup(2))
    })

    it.each([
        ['broken JSON', '{'],
        ['null', 'null'],
        ['another version', JSON.stringify({ ...lookup, version: 2 })],
        ['another lookup number', json({}, 3)],
        ['issues that are not an object', json(null)],
        ['issues in a list', json([])],
        ['a key that is not an issue number', json({ '02001': location })],
        ['an issue of another lookup', json({ 3001: location })],
        ['a location that is not an object', json({ 2001: 'atlas/valve-index/0' })],
        ['an unknown tool', json({ 2001: { ...location, tool: 'hmdq' } })],
        ['a headset that is not an id', json({ 2001: { ...location, headset: '../../etc' } })],
        ['a headset that is not text', json({ 2001: { ...location, headset: 7 } })],
        ['a negative page', json({ 2001: { ...location, page: -1 } })],
        ['a fractional page', json({ 2001: { ...location, page: 0.5 } })],
        ['a page in text', json({ 2001: { ...location, page: '0' } })],
        ['a location with another field', json({ 2001: { ...location, author: 'lens-fox' } })],
    ])('rejects %s', (_description, text) => {
        expect(parseLookup(text, 2)).toBeNull()
    })
})

describe('parseContributor', () => {
    const location = { tool: 'wimfov', headset: 'valve-index', page: 0 } as const
    const contributor = withContributorMeasure(
        withContributorMeasure(emptyContributor('Lens-Fox'), 'Lens-Fox', 12, location),
        'Lens-Fox',
        3,
        { ...location, tool: 'atlas' },
    )
    const json = (fields: Record<string, unknown>): string =>
        JSON.stringify({ version: 1, author: 'Lens-Fox', measures: { 12: location }, ...fields })

    it('reads a file it wrote, for the login in any case', () => {
        expect(parseContributor(serializeContributor(contributor), 'lens-fox')).toEqual(contributor)
        expect(parseContributor(serializeContributor(emptyContributor('a')), 'A')).toEqual(emptyContributor('a'))
    })

    it.each([
        ['broken JSON', '{'],
        ['null', 'null'],
        ['another version', json({ version: 2 })],
        ['another field', json({ note: 'hi' })],
        ['an author that is not text', json({ author: 7 })],
        ['an author that is not a login', json({ author: 'lens fox' })],
        ['another person', json({ author: 'quiet-owl' })],
        ['measures that are not an object', json({ measures: null })],
        ['measures in a list', json({ measures: [] })],
        ['a key that is not an issue number', json({ measures: { '012': location } })],
        ['an unknown tool', json({ measures: { 12: { ...location, tool: 'hmdq' } } })],
        ['a headset that is not an id', json({ measures: { 12: { ...location, headset: '../x' } } })],
        ['a negative page', json({ measures: { 12: { ...location, page: -1 } } })],
        [
            'more measures than one person sends',
            json({ measures: Object.fromEntries(Array.from({ length: maximumContributorMeasures + 1 }, (_, offset) => [offset + 1, location])) }),
        ],
    ])('rejects %s', (_description, text) => {
        expect(parseContributor(text, 'lens-fox')).toBeNull()
    })
})

describe('parseIndex', () => {
    it('reads an index it wrote', () => {
        const index = withSummary(emptyIndex(), 'wimfov', 'pimax-crystal-light', { count: 3, pages: 1 })

        expect(parseIndex(serialize(index))).toEqual(index)
        const withAverages = withRendered(withRendered(index, 'valve-index', 2), 'bigscreen-beyond-2', 1)

        expect(parseIndex(serialize(withAverages))).toEqual(withAverages)
    })

    const withHeadsets = (headsets: unknown): string => JSON.stringify({ version: 1, headsets })
    const summary = { count: 1, pages: 1 }

    it.each([
        ['broken JSON', '{'],
        ['null', 'null'],
        ['another version', '{"version":2,"headsets":{}}'],
        ['no headsets', '{"version":1}'],
        ['headsets that are null', withHeadsets(null)],
        ['an unknown tool', withHeadsets({ hmdq: {} })],
        ['summaries in a list', withHeadsets({ atlas: [] })],
        ['a headset that is not an id', withHeadsets({ atlas: { '../x': summary } })],
        ['a summary that is not an object', withHeadsets({ atlas: { 'valve-index': 1 } })],
        ['a count of zero', withHeadsets({ atlas: { 'valve-index': { ...summary, count: 0 } } })],
        ['a fractional count', withHeadsets({ atlas: { 'valve-index': { ...summary, count: 1.5 } } })],
        ['no pages', withHeadsets({ atlas: { 'valve-index': { ...summary, pages: 0 } } })],
        ['pages in text', withHeadsets({ atlas: { 'valve-index': { ...summary, pages: '1' } } })],
        ['averages in a list', '{"version":1,"headsets":{},"rendered":[]}'],
        ['an average of a headset that is not an id', '{"version":1,"headsets":{},"rendered":{"../x":1}}'],
        ['an average of no measure', '{"version":1,"headsets":{},"rendered":{"valve-index":0}}'],
    ])('rejects %s', (_description, text) => {
        expect(parseIndex(text)).toBeNull()
    })
})
