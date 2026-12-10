/** Data files held in memory, and the issue bodies and events the submission workflow's tests send. */

import { renderIssueBody } from '../../src/lib/issueForm'
import type { DataFiles } from '../../src/lib/storeFiles'
import { pagePath } from '../../src/lib/storeLayout'
import type { ActionEvent } from '../../src/lib/submissionEvent'
import { atlasSubmission, issueFieldsOf, testHmdSubmission } from './fixtures'

export interface MemoryFiles extends DataFiles {
    readonly contents: Map<string, string>
}

export function memoryFiles(initial: Record<string, string> = {}): MemoryFiles {
    const contents = new Map(Object.entries(initial))

    return {
        contents,
        read: (path) => contents.get(path) ?? null,
        write: (path, content) => {
            contents.set(path, content)
        },
        remove: (path) => {
            contents.delete(path)
        },
    }
}

export const atlasBody = renderIssueBody(issueFieldsOf(atlasSubmission))
export const valveSubmission = { ...testHmdSubmission, headset: 'valve-index' }
export const valveBody = renderIssueBody(issueFieldsOf(valveSubmission))
export const otherBody = renderIssueBody(issueFieldsOf({ ...atlasSubmission, headset: 'other', otherHeadsetName: 'Meta Boba 3 prototype' }))
export const openedAt = '2026-11-24T09:15:02Z'
export const atlasPage = pagePath('atlas', 'bigscreen-beyond-2', 0)

interface PayloadParts {
    action?: string
    labels?: unknown
    login?: string
    body?: unknown
    number?: unknown
    extra?: Record<string, unknown>
    issueExtra?: Record<string, unknown>
}

/** A GitHub event payload about a submission issue, as the workflow receives it. */
export function payload({
    action = 'opened',
    labels = [{ name: 'submission' }],
    login = 'Someone',
    body = atlasBody,
    number = 42,
    extra = {},
    issueExtra = {},
}: PayloadParts = {}): unknown {
    return { action, issue: { number, user: { login }, labels, body, created_at: openedAt, ...issueExtra }, ...extra }
}

export const submissionEvent = (body: string, issue = 42, created: string | null = null): ActionEvent => ({
    kind: 'submission',
    issue,
    author: 'someone',
    body,
    created,
})
export const withdrawEvent = (issue = 42): ActionEvent => ({ kind: 'withdraw', issue, author: 'someone' })
