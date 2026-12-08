/**
 * The GitHub event the submission workflow acts on. The payload is attacker-controlled (issue
 * body, comment, logins), so it is read field by field.
 */

import { withdrawCommand } from './issueForm.ts'
import { ownField } from './json.ts'
import { isIssueTimestamp } from './storeSchema.ts'
import { loginPattern } from './submission.ts'

export const submissionLabel = 'submission'
export const withdrawnLabel = 'withdrawn'
export const recheckCommand = '/recheck'
/** GitHub's `author_association` values of people with write access to the repository. */
const maintainerAssociations: readonly unknown[] = ['OWNER', 'MEMBER', 'COLLABORATOR']

export type ActionEvent =
  | {
      readonly kind: 'submission'
      readonly issue: number
      readonly author: string
      readonly body: string
      /** When the issue was opened (see `isIssueTimestamp`), or null when the event gives no valid timestamp. */
      readonly created: string | null
    }
  | { readonly kind: 'withdraw'; readonly issue: number; readonly author: string }

function loginOf(user: unknown): string | null {
  const login = ownField(user, 'login')
  return typeof login === 'string' && loginPattern.test(login) ? login : null
}

function labelsOf(issue: unknown): readonly string[] {
  const labels = ownField(issue, 'labels')
  return Array.isArray(labels) ? labels.map((label) => ownField(label, 'name')).filter((name) => typeof name === 'string') : []
}

/**
 * The event to act on, or null for anything else: other actions, issues without the submission
 * label or already withdrawn, pull requests, edits that leave the body alone, `/withdraw` from
 * anyone but the issue author, and `/recheck` from anyone without write access.
 */
export function readEvent(eventName: string, payload: unknown): ActionEvent | null {
  const issue = ownField(payload, 'issue')
  const action = ownField(payload, 'action')
  const number = ownField(issue, 'number')
  const author = loginOf(ownField(issue, 'user'))
  const labels = labelsOf(issue)
  if (typeof number !== 'number' || !Number.isSafeInteger(number) || number < 1 || author === null) return null
  if (!labels.includes(submissionLabel) || labels.includes(withdrawnLabel)) return null
  if (ownField(issue, 'pull_request') !== undefined) return null
  const createdAt = ownField(issue, 'created_at')
  const created = isIssueTimestamp(createdAt) ? createdAt : null

  if (eventName === 'issues') {
    const bodyChanged = ownField(ownField(payload, 'changes'), 'body') !== undefined
    if (action !== 'opened' && !(action === 'edited' && bodyChanged)) return null
    const body = ownField(issue, 'body')
    return { kind: 'submission', issue: number, author, body: typeof body === 'string' ? body : '', created }
  }
  if (eventName === 'issue_comment' && action === 'created') {
    const comment = ownField(payload, 'comment')
    const text = ownField(comment, 'body')
    const commenter = loginOf(ownField(comment, 'user'))
    const command = typeof text === 'string' ? text.trim() : ''
    // Logins are case-insensitive on GitHub.
    if (command === withdrawCommand && commenter?.toLowerCase() === author.toLowerCase()) {
      return { kind: 'withdraw', issue: number, author }
    }
    if (command === recheckCommand && maintainerAssociations.includes(ownField(comment, 'author_association'))) {
      const body = ownField(issue, 'body')
      return { kind: 'submission', issue: number, author, body: typeof body === 'string' ? body : '', created }
    }
  }
  return null
}
