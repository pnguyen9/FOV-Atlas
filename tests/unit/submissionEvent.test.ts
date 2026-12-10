import { describe, expect, it } from 'vitest'
import { readEvent } from '../../src/lib/submissionEvent'
import { atlasBody, openedAt, payload } from './actionFixtures'

const comment = (text: string, login = 'someone', action = 'created', association = 'NONE'): unknown =>
    payload({ action, extra: { comment: { body: text, user: { login }, author_association: association } } })

describe('readEvent', () => {
    it('reads an opened submission', () => {
        expect(readEvent('issues', payload())).toEqual({ kind: 'submission', issue: 42, author: 'Someone', body: atlasBody, created: openedAt })
    })

    it.each([
        ['missing', undefined],
        ['not text', 1_764_000_000],
        ['not a timestamp', '24 November 2026'],
        ['a day that does not exist', '2026-02-30T09:15:02Z'],
    ])('reads a creation date that is %s as unknown', (_description, createdAt) => {
        expect(readEvent('issues', payload({ issueExtra: { created_at: createdAt } }))).toMatchObject({ created: null })
    })

    it('reads an edit of the body', () => {
        const event = readEvent('issues', payload({ action: 'edited', extra: { changes: { body: { from: '' } } } }))

        expect(event?.kind).toBe('submission')
    })

    it('reads a missing body as empty', () => {
        expect(readEvent('issues', payload({ body: null }))).toMatchObject({ body: '' })
    })

    it('reads /withdraw from the issue author, whatever the case of the login', () => {
        expect(readEvent('issue_comment', comment('  /withdraw\n'))).toEqual({ kind: 'withdraw', issue: 42, author: 'Someone' })
    })

    it.each(['OWNER', 'MEMBER', 'COLLABORATOR'])('reads /recheck from a maintainer (%s) as the issue as it stands', (association) => {
        expect(readEvent('issue_comment', comment(' /recheck\n', 'maintainer', 'created', association))).toEqual({
            kind: 'submission',
            issue: 42,
            author: 'Someone',
            body: atlasBody,
            created: openedAt,
        })
    })

    it('reads a missing body as empty on /recheck', () => {
        const event = payload({
            action: 'created',
            body: null,
            extra: { comment: { body: '/recheck', user: { login: 'maintainer' }, author_association: 'OWNER' } },
        })

        expect(readEvent('issue_comment', event)).toMatchObject({ body: '' })
    })

    it.each([
        ['a payload that is not an object', 'issues', null],
        ['another issue action', 'issues', payload({ action: 'closed' })],
        ['an edit of the title only', 'issues', payload({ action: 'edited', extra: { changes: { title: { from: '' } } } })],
        ['an issue without the submission label', 'issues', payload({ labels: [{ name: 'bug' }] })],
        ['labels that are not a list', 'issues', payload({ labels: 'submission' })],
        ['a withdrawn issue', 'issues', payload({ labels: [{ name: 'submission' }, { name: 'withdrawn' }] })],
        ['a pull request', 'issue_comment', payload({ issueExtra: { pull_request: {} } })],
        ['an issue number that is not a positive integer', 'issues', payload({ number: 0 })],
        ['an issue number that is text', 'issues', payload({ number: '42' })],
        ['an invalid login', 'issues', payload({ login: 'some one' })],
        ['/withdraw from someone else', 'issue_comment', comment('/withdraw', 'other')],
        ['/withdraw from a comment without a user', 'issue_comment', payload({ action: 'created', extra: { comment: { body: '/withdraw' } } })],
        ['/withdraw from an invalid login', 'issue_comment', comment('/withdraw', 'some one')],
        ['another comment', 'issue_comment', comment('/withdraw please')],
        ['/recheck from the issue author', 'issue_comment', comment('/recheck')],
        ['/recheck from a contributor without write access', 'issue_comment', comment('/recheck', 'other', 'created', 'CONTRIBUTOR')],
        ['/recheck without an association', 'issue_comment', payload({ extra: { comment: { body: '/recheck', user: { login: 'other' } } } })],
        ['an edited /recheck', 'issue_comment', comment('/recheck', 'other', 'edited', 'OWNER')],
        ['an edited comment', 'issue_comment', comment('/withdraw', 'someone', 'edited')],
        ['a comment without text', 'issue_comment', payload({ extra: { comment: { user: { login: 'someone' } } } })],
        ['another event', 'push', payload()],
    ])('ignores %s', (_description, eventName, eventPayload) => {
        expect(readEvent(eventName, eventPayload)).toBeNull()
    })
})
