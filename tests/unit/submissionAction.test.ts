import { describe, expect, it } from 'vitest'
import { renderIssueBody } from '../../src/lib/issueForm'
import { messageFor } from '../../src/lib/actionComments'
import type { DataFiles } from '../../src/lib/storeFiles'
import { readEvent } from '../../src/lib/submissionEvent'
import { runAction } from '../../src/lib/submissionAction'
import { aggregatePath, entriesPerPage, indexPath, lookupPath, pagePath } from '../../src/lib/storeLayout'
import { parsePage } from '../../src/lib/storeSchema'
import { parseRenderedAverage, renderedPath } from '../../src/lib/renderedAverage'
import { vrhpResultsLink } from '../../src/lib/vrhpLink'
import { wimfovResultLink } from '../../src/lib/wimfov'
import type { Tool } from '../../src/lib/submission'
import { atlasSubmission, encodeVrhpPayload, issueFieldsOf, testHmdSubmission, wimfovPage, wimfovResultId } from './fixtures'
import {
    atlasBody,
    atlasPage,
    memoryFiles,
    openedAt,
    otherBody,
    payload,
    submissionEvent,
    valveBody,
    withdrawEvent,
    type MemoryFiles,
} from './actionFixtures'

describe('runAction', () => {
    const json = (files: MemoryFiles, path: string): unknown => JSON.parse(files.contents.get(path) ?? 'null')
    const issuesOn = (files: MemoryFiles, tool: Tool, headset: string, page: number): string[] =>
        Object.keys(parsePage(files.contents.get(pagePath(tool, headset, page)) ?? '', tool, headset, page)?.entries ?? {})

    /** Stores issues 1 to `count` on the atlas headset. */
    function filled(count: number): MemoryFiles {
        const files = memoryFiles()

        for (let issue = 1; issue <= count; issue += 1) runAction(submissionEvent(atlasBody, issue), files)
        return files
    }

    it('stores an accepted submission with its aggregate, the index and the issue lookup', () => {
        const files = memoryFiles()
        const result = runAction(submissionEvent(atlasBody), files)

        expect(result.outcome).toBe('accepted')
        expect(result.message).toContain('`bigscreen-beyond-2`')
        expect(result.commitMessage).toBe('Store submission #42 (atlas/bigscreen-beyond-2)')
        const page = parsePage(files.contents.get(atlasPage) ?? '', 'atlas', 'bigscreen-beyond-2', 0)

        expect(page?.entries['42']).toEqual({ author: 'someone', submission: atlasSubmission })
        expect(files.contents.get(aggregatePath('atlas', 'bigscreen-beyond-2'))).toContain('"count": 1')
        expect(json(files, indexPath)).toEqual({ version: 1, headsets: { atlas: { 'bigscreen-beyond-2': { count: 1, pages: 1 } } } })
        expect(json(files, lookupPath(0))).toEqual({
            version: 1,
            lookup: 0,
            issues: { 42: { tool: 'atlas', headset: 'bigscreen-beyond-2', page: 0 } },
        })
    })

    it('stores the day the issue was opened and keeps it through edits, moves and rechecks', () => {
        const files = memoryFiles()

        runAction(submissionEvent(atlasBody, 42, openedAt), files)
        const createdOn = (tool: Tool, headset: string): unknown =>
            parsePage(files.contents.get(pagePath(tool, headset, 0)) ?? '', tool, headset, 0)?.entries['42']?.created

        expect(files.contents.get(atlasPage)).toContain(`"42":{"author":"someone","created":"${openedAt}","submission":`)
        runAction(submissionEvent(renderIssueBody(issueFieldsOf({ ...atlasSubmission, ipd: 60 })), 42, '2026-11-30T10:00:00Z'), files)
        expect(createdOn('atlas', 'bigscreen-beyond-2')).toBe(openedAt)
        runAction(submissionEvent(valveBody, 42, null), files)
        expect(createdOn('testhmd', 'valve-index')).toBe(openedAt)
    })

    it('stores no date when the event has none, and dates the entry on a later event that has one', () => {
        const files = memoryFiles()

        runAction(submissionEvent(atlasBody), files)
        expect(files.contents.get(atlasPage)).not.toContain('"created"')
        runAction(submissionEvent(atlasBody, 42, openedAt), files)
        expect(parsePage(files.contents.get(atlasPage) ?? '', 'atlas', 'bigscreen-beyond-2', 0)?.entries['42']?.created).toBe(openedAt)
    })

    it('stores the same entry when an edit turns a bare VR Headset Picker value into its share link', () => {
        const results = encodeVrhpPayload()
        const bodyWith = (measure: string): string =>
            renderIssueBody({ ...issueFieldsOf({ ...atlasSubmission, tool: 'vrhp', ceiling: { source: 'none' } }), measure })
        const files = memoryFiles()

        expect(runAction(submissionEvent(bodyWith(results), 42, openedAt), files).outcome).toBe('accepted')
        const before = new Map(files.contents)
        const edited = readEvent(
            'issues',
            payload({ action: 'edited', body: bodyWith(vrhpResultsLink(results) ?? ''), extra: { changes: { body: { from: '' } } } }),
        )

        expect(edited).not.toBeNull()

        if (edited === null) return
        expect(runAction({ ...edited, author: 'someone' }, files).outcome).toBe('accepted')
        expect(files.contents).toEqual(before)
        expect(files.contents.get(pagePath('vrhp', 'bigscreen-beyond-2', 0))).toContain(`"linkData":"${results}"`)
    })

    it('replaces an edited submission on its page when it stays on its headset', () => {
        const files = filled(entriesPerPage + 1)
        const edited = renderIssueBody(issueFieldsOf({ ...atlasSubmission, ipd: 60 }))

        expect(runAction(submissionEvent(edited, 5), files).outcome).toBe('accepted')
        const page = parsePage(files.contents.get(atlasPage) ?? '', 'atlas', 'bigscreen-beyond-2', 0)

        expect(page?.entries['5']?.submission.ipd).toBe(60)
        expect(issuesOn(files, 'atlas', 'bigscreen-beyond-2', 1)).toEqual([String(entriesPerPage + 1)])
        expect(json(files, indexPath)).toEqual({
            version: 1,
            headsets: { atlas: { 'bigscreen-beyond-2': { count: entriesPerPage + 1, pages: 2 } } },
        })
    })

    it('moves an edited submission to its new headset', () => {
        const files = memoryFiles()

        runAction(submissionEvent(atlasBody), files)
        runAction(submissionEvent(atlasBody, 43), files)
        expect(runAction(submissionEvent(valveBody), files).outcome).toBe('accepted')
        expect(issuesOn(files, 'atlas', 'bigscreen-beyond-2', 0)).toEqual(['43'])
        expect(issuesOn(files, 'testhmd', 'valve-index', 0)).toEqual(['42'])
        expect(json(files, indexPath)).toEqual({
            version: 1,
            headsets: { atlas: { 'bigscreen-beyond-2': { count: 1, pages: 1 } }, testhmd: { 'valve-index': { count: 1, pages: 1 } } },
        })
        expect(json(files, lookupPath(0))).toMatchObject({ issues: { 42: { tool: 'testhmd', headset: 'valve-index', page: 0 } } })
    })

    it('reads and writes the index and the issue lookup once per event, even when a measure moves', () => {
        const files = memoryFiles()

        runAction(submissionEvent(atlasBody), files)
        const reads: string[] = []
        const writes: string[] = []
        const counted: DataFiles = {
            read: (path) => {
                reads.push(path)
                return files.read(path)
            },
            write: (path, content) => {
                writes.push(path)
                files.write(path, content)
            },
            remove: (path) => {
                files.remove(path)
            },
        }

        expect(runAction(submissionEvent(valveBody), counted).outcome).toBe('accepted')
        const times = (paths: readonly string[], path: string): number => paths.filter((item) => item === path).length

        expect([times(reads, indexPath), times(reads, lookupPath(0))]).toEqual([1, 1])
        expect([times(writes, indexPath), times(writes, lookupPath(0))]).toEqual([1, 1])
    })

    it('removes the old headset entirely when its last submission moves away', () => {
        const files = memoryFiles()

        runAction(submissionEvent(atlasBody), files)
        runAction(submissionEvent(valveBody), files)
        expect(files.contents.has(atlasPage)).toBe(false)
        expect(files.contents.has(aggregatePath('atlas', 'bigscreen-beyond-2'))).toBe(false)
        expect(json(files, indexPath)).toEqual({ version: 1, headsets: { testhmd: { 'valve-index': { count: 1, pages: 1 } } } })
    })

    it('starts a new page once the last one is full', () => {
        const files = filled(entriesPerPage + 1)

        expect(issuesOn(files, 'atlas', 'bigscreen-beyond-2', 0)).toHaveLength(entriesPerPage)
        expect(issuesOn(files, 'atlas', 'bigscreen-beyond-2', 1)).toEqual([String(entriesPerPage + 1)])
        expect(json(files, lookupPath(0))).toMatchObject({ issues: { [entriesPerPage + 1]: { page: 1 } } })
        expect(json(files, aggregatePath('atlas', 'bigscreen-beyond-2'))).toMatchObject({ count: entriesPerPage + 1 })
    })

    it('leaves a gap on an earlier page and keeps appending to the last one', () => {
        const files = filled(entriesPerPage + 1)

        expect(runAction(withdrawEvent(1), files).outcome).toBe('withdrawn')
        expect(issuesOn(files, 'atlas', 'bigscreen-beyond-2', 0)).toHaveLength(entriesPerPage - 1)
        runAction(submissionEvent(atlasBody, 5000), files)
        expect(issuesOn(files, 'atlas', 'bigscreen-beyond-2', 1)).toEqual([String(entriesPerPage + 1), '5000'])
        expect(json(files, indexPath)).toEqual({
            version: 1,
            headsets: { atlas: { 'bigscreen-beyond-2': { count: entriesPerPage + 1, pages: 2 } } },
        })
        expect(json(files, lookupPath(5))).toEqual({
            version: 1,
            lookup: 5,
            issues: { 5000: { tool: 'atlas', headset: 'bigscreen-beyond-2', page: 1 } },
        })
    })

    it('drops trailing pages left empty, however many', () => {
        const files = filled(entriesPerPage + 1)

        for (let issue = 1; issue <= entriesPerPage; issue += 1) runAction(withdrawEvent(issue), files)
        expect(files.contents.get(atlasPage)).toContain('"entries":{}')
        runAction(withdrawEvent(entriesPerPage + 1), files)
        expect([...files.contents.keys()]).toEqual([indexPath])
        expect(json(files, indexPath)).toEqual({ version: 1, headsets: {} })
    })

    it('keeps an empty page that has a later page after it', () => {
        const files = filled(entriesPerPage + 1)

        for (let issue = 1; issue <= entriesPerPage; issue += 1) runAction(withdrawEvent(issue), files)
        expect(json(files, indexPath)).toEqual({ version: 1, headsets: { atlas: { 'bigscreen-beyond-2': { count: 1, pages: 2 } } } })
        expect(files.contents.has(lookupPath(0))).toBe(true)
    })

    it('uses the fetched WIMFOV page', () => {
        const fields = { ...issueFieldsOf(atlasSubmission), tool: 'wimfov', measure: '', 'wimfov-link': wimfovResultLink(wimfovResultId) }
        const files = memoryFiles()

        expect(runAction(submissionEvent(renderIssueBody(fields)), files, { wimfovPage: wimfovPage() }).outcome).toBe('accepted')
        expect(files.contents.has(pagePath('wimfov', 'bigscreen-beyond-2', 0))).toBe(true)
    })

    it('checks a headset missing from the catalog but stores nothing, waiting for a maintainer', () => {
        const files = memoryFiles()
        const result = runAction(submissionEvent(otherBody), files)

        expect(result).toMatchObject({ outcome: 'new-headset', commitMessage: '' })
        expect(result.message).toContain('A maintainer will check the model')
        expect(result.message).not.toContain('Boba')
        expect(result.message).not.toContain('accepted earlier')
        expect(files.contents.size).toBe(0)
    })

    it('keeps the accepted version when an edit moves the issue to a headset missing from the catalog', () => {
        const files = memoryFiles()

        runAction(submissionEvent(atlasBody), files)
        const stored = new Map(files.contents)
        const result = runAction(submissionEvent(otherBody), files)

        expect(result.outcome).toBe('new-headset')
        expect(result.message).toContain('accepted earlier stays published')
        expect(files.contents).toEqual(stored)
    })

    it('rejects a headset missing from the catalog when something else is invalid', () => {
        expect(runAction(submissionEvent(otherBody.replace('in-between', 'deep')), memoryFiles()).outcome).toBe('invalid')
    })

    it('answers an invalid submission with the reason and stores nothing', () => {
        const files = memoryFiles()
        const result = runAction(submissionEvent(atlasBody.replace('### Note', '### Notes')), files)

        expect(result).toMatchObject({ outcome: 'invalid', commitMessage: '' })
        expect(result.message).toContain(messageFor('body-malformed'))
        expect(result.message).not.toContain('accepted earlier')
        expect(files.contents.size).toBe(0)
    })

    it('keeps the accepted version when an edit makes the issue invalid, and says so', () => {
        const files = memoryFiles()

        runAction(submissionEvent(atlasBody), files)
        const stored = new Map(files.contents)
        const result = runAction(submissionEvent(atlasBody.replace('### Note', '### Notes')), files)

        expect(result.outcome).toBe('invalid')
        expect(result.message).toContain('accepted earlier stays published')
        expect(files.contents).toEqual(stored)
    })

    it('removes a withdrawn submission, its empty page, its aggregate and its lookup', () => {
        const files = memoryFiles()

        runAction(submissionEvent(atlasBody), files)
        const result = runAction(withdrawEvent(), files)

        expect(result).toMatchObject({ outcome: 'withdrawn', commitMessage: 'Withdraw submission #42' })
        expect([...files.contents.keys()]).toEqual([indexPath])
        expect(json(files, indexPath)).toEqual({ version: 1, headsets: {} })
    })

    describe('averaged rendered field of view', () => {
        const stock = { ...atlasSubmission, tuning: { physicallyModded: false, driverTuned: false, details: '' } }
        const bodyOf = (submission: typeof atlasSubmission): string => renderIssueBody(issueFieldsOf(submission))
        const widened = (degrees: number): typeof atlasSubmission => {
            const { ceiling } = atlasSubmission

            if (ceiling.source !== 'measured') throw new Error('no edges')
            return {
                ...stock,
                ceiling: {
                    ...ceiling,
                    left: { ...ceiling.left, left: ceiling.left.left + degrees },
                    right: { ...ceiling.right, right: ceiling.right.right + degrees },
                },
            }
        }
        const averagePath = renderedPath('bigscreen-beyond-2')

        it('rebuilds the model’s average with each FOV Atlas measure, leaving driver-tuned ones out', () => {
            const files = memoryFiles()

            expect(runAction(submissionEvent(atlasBody, 1), files).renderedDiffers).toBe(false)
            expect(files.contents.has(averagePath)).toBe(false)
            expect(runAction(submissionEvent(bodyOf(stock), 2), files)).toMatchObject({ outcome: 'accepted', renderedDiffers: false })
            expect(parseRenderedAverage(files.contents.get(averagePath) ?? '', 'bigscreen-beyond-2')?.count).toBe(1)
            expect(json(files, indexPath)).toMatchObject({ rendered: { 'bigscreen-beyond-2': 1 } })
            runAction(submissionEvent(bodyOf(widened(2)), 3), files)
            expect(parseRenderedAverage(files.contents.get(averagePath) ?? '', 'bigscreen-beyond-2')?.values.horizontal).toMatchObject({
                count: 2,
                min: 110,
                max: 114,
            })
        })

        it('stores a measure far from the average anyway, saying which values differ and by how much', () => {
            const files = memoryFiles()

            runAction(submissionEvent(bodyOf(stock), 1), files)
            const result = runAction(submissionEvent(bodyOf(widened(3)), 2), files)

            expect(result).toMatchObject({ outcome: 'accepted', renderedDiffers: true })
            expect(result.message).toContain('differs by more than 4° from the average of this model\'s other measures')
            expect(result.message).toContain('horizontal, both eyes: 116.0°, against 110.0° on average over the 1 other measure (6.0° apart)')
            expect(result.message).not.toContain('left eye, left edge')
            expect(result.message).not.toMatch(/[\r\n]/)
            expect(files.contents.get(averagePath)).toContain('"count": 2')
        })

        it('leaves the measure itself out of the average it is checked against, on an edit too', () => {
            const files = memoryFiles()

            runAction(submissionEvent(bodyOf(stock), 1), files)
            runAction(submissionEvent(bodyOf(stock), 2), files)
            expect(runAction(submissionEvent(bodyOf(widened(1)), 2), files).renderedDiffers).toBe(false)
            const edited = runAction(submissionEvent(bodyOf(widened(5)), 2), files)

            expect(edited.message).toContain('average over the 1 other measure')
            expect(edited.message).toContain('(10.0° apart)')
            expect(runAction(submissionEvent(bodyOf(widened(5)), 3), files).message).toContain('over the 2 other measures')
        })

        it('drops the average and its listing once its last measure is withdrawn', () => {
            const files = memoryFiles()

            runAction(submissionEvent(bodyOf(stock)), files)
            runAction(withdrawEvent(), files)
            expect(files.contents.has(averagePath)).toBe(false)
            expect(json(files, indexPath)).toEqual({ version: 1, headsets: {} })
        })

        const averageIn = (files: MemoryFiles, headset: string): ReturnType<typeof parseRenderedAverage> =>
            parseRenderedAverage(files.contents.get(renderedPath(headset)) ?? '', headset)

        it('rebuilds both models’ averages when an edit moves a measure to another headset', () => {
            const files = memoryFiles()

            runAction(submissionEvent(bodyOf(stock), 1), files)
            runAction(submissionEvent(bodyOf(stock), 2), files)
            runAction(submissionEvent(bodyOf({ ...stock, headset: 'valve-index' }), 2), files)
            expect(averageIn(files, 'bigscreen-beyond-2')?.count).toBe(1)
            expect(averageIn(files, 'valve-index')?.count).toBe(1)
            expect(json(files, indexPath)).toMatchObject({ rendered: { 'bigscreen-beyond-2': 1, 'valve-index': 1 } })
            runAction(submissionEvent(bodyOf({ ...stock, headset: 'valve-index' }), 1), files)
            expect(files.contents.has(averagePath)).toBe(false)
            expect(averageIn(files, 'valve-index')?.count).toBe(2)
            expect(json(files, indexPath)).toMatchObject({ rendered: { 'valve-index': 2 } })
            expect(json(files, indexPath)).not.toHaveProperty(['rendered', 'bigscreen-beyond-2'])
        })

        it('drops a measure from the average when an edit changes its tool away from FOV Atlas', () => {
            const files = memoryFiles()

            runAction(submissionEvent(bodyOf(stock), 1), files)
            runAction(submissionEvent(bodyOf(stock), 2), files)
            const testHmd = { ...testHmdSubmission, tuning: stock.tuning }

            expect(runAction(submissionEvent(bodyOf(testHmd), 2), files)).toMatchObject({ outcome: 'accepted', renderedDiffers: false })
            expect(averageIn(files, 'bigscreen-beyond-2')?.count).toBe(1)
            expect(json(files, indexPath)).toMatchObject({ rendered: { 'bigscreen-beyond-2': 1 } })
            runAction(submissionEvent(bodyOf(testHmd), 1), files)
            expect(files.contents.has(averagePath)).toBe(false)
            expect(json(files, indexPath)).not.toHaveProperty('rendered')
        })

        it('takes a measure edited to driver-tuned out of the average, unflagged', () => {
            const files = memoryFiles()

            runAction(submissionEvent(bodyOf(stock), 1), files)
            expect(runAction(submissionEvent(bodyOf(widened(5)), 2), files).renderedDiffers).toBe(true)
            const tuned = { ...widened(5), tuning: atlasSubmission.tuning }
            const result = runAction(submissionEvent(bodyOf(tuned), 2), files)

            expect(result).toMatchObject({ outcome: 'accepted', renderedDiffers: false })
            expect(result.message).not.toContain('Note for the maintainers')
            expect(averageIn(files, 'bigscreen-beyond-2')?.count).toBe(1)
            expect(averageIn(files, 'bigscreen-beyond-2')?.values.horizontal).toMatchObject({ min: 110, max: 110 })
        })

        it('rebuilds the average on a maintainer’s /recheck', () => {
            const files = memoryFiles()

            runAction(submissionEvent(bodyOf(stock), 1), files)
            const recheck = readEvent(
                'issue_comment',
                payload({
                    action: 'created',
                    number: 2,
                    body: bodyOf(widened(5)),
                    extra: { comment: { body: '/recheck', user: { login: 'maintainer' }, author_association: 'OWNER' } },
                }),
            )

            if (recheck === null) throw new Error('no event')
            expect(runAction(recheck, files)).toMatchObject({ outcome: 'accepted', renderedDiffers: true })
            expect(averageIn(files, 'bigscreen-beyond-2')?.count).toBe(2)
            expect(json(files, indexPath)).toMatchObject({ rendered: { 'bigscreen-beyond-2': 2 } })
        })

        it('rewrites the average without a withdrawn measure while others remain', () => {
            const files = memoryFiles()

            runAction(submissionEvent(bodyOf(stock), 1), files)
            runAction(submissionEvent(bodyOf(widened(2)), 2), files)
            runAction(submissionEvent(bodyOf(widened(4)), 3), files)
            expect(runAction(withdrawEvent(2), files).outcome).toBe('withdrawn')
            expect(averageIn(files, 'bigscreen-beyond-2')?.count).toBe(2)
            expect(averageIn(files, 'bigscreen-beyond-2')?.values.horizontal).toMatchObject({ count: 2, min: 110, max: 118 })
            expect(json(files, indexPath)).toMatchObject({ rendered: { 'bigscreen-beyond-2': 2 } })
        })

        it('leaves the average alone for other tools', () => {
            const files = memoryFiles()

            runAction(submissionEvent(bodyOf(stock), 1), files)
            const before = files.contents.get(averagePath)
            const testHmd = { ...testHmdSubmission, tuning: stock.tuning, headset: 'bigscreen-beyond-2' }

            expect(runAction(submissionEvent(bodyOf(testHmd), 2), files)).toMatchObject({ outcome: 'accepted', renderedDiffers: false })
            expect(files.contents.get(averagePath)).toBe(before)
        })
    })

    it('says so when there is nothing to withdraw', () => {
        expect(runAction(withdrawEvent(), memoryFiles())).toMatchObject({ outcome: 'not-found', commitMessage: '' })
    })
})
