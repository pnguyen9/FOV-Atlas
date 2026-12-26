import { describe, expect, it, vi } from 'vitest'
import { openSession, type XrSessionLike } from '../../src/lib/xrSession'
import { environmentWith, FakeSession } from './xrFixtures'

describe('openSession', () => {
    it('opens a session drawing on a layer of the page context, in a space facing the room', async () => {
        const session = new FakeSession()
        const space = {}
        const requestReferenceSpace = vi.fn(() => Promise.resolve(space))

        session.requestReferenceSpace = requestReferenceSpace
        const requestSession = vi.fn(() => Promise.resolve(session))
        const environment = environmentWith(session, { requestSession })
        const opening = await openSession(environment, () => undefined)

        expect(requestSession).toHaveBeenCalledWith('immersive-vr', { requiredFeatures: ['local'] })
        expect(requestReferenceSpace).toHaveBeenCalledWith('local')

        if (!opening.ok) throw new Error('not opened')
        expect(opening.session).toBe(session)
        expect(opening.space).toBe(space)
        expect(session.renderState).toEqual({ baseLayer: opening.layer, depthNear: 0.05, depthFar: 1000 })
        expect(session.endCalls).toBe(0)
    })

    it('hands the session over before setting it up, so events during setup are heard', async () => {
        const session = new FakeSession()
        const heard: string[] = []

        session.requestReferenceSpace = () => {
            session.dispatch('visibilitymaskchange', {})
            return Promise.resolve({})
        }
        const opening = await openSession(environmentWith(session), (granted) => {
            expect(session.renderState).toBeNull()
            granted.addEventListener('visibilitymaskchange', () => heard.push('mask'))
        })

        expect(opening.ok).toBe(true)
        expect(heard).toEqual(['mask'])
    })

    it('fails with no session when the browser refuses one', async () => {
        const granted = vi.fn()
        const environment = environmentWith(new FakeSession(), { requestSession: () => Promise.reject(new Error('NotAllowedError')) })

        expect(await openSession(environment, granted)).toEqual({ ok: false })
        expect(granted).not.toHaveBeenCalled()
    })

    const failingSetups: [string, (session: FakeSession) => Parameters<typeof openSession>[0]][] = [
        [
            'a layer the context cannot make',
            (session) => ({
                ...environmentWith(session),
                createLayer: () => {
                    throw new Error('InvalidStateError')
                },
            }),
        ],
        [
            'a layer the session refuses',
            (session) => {
                session.updateRenderState = () => {
                    throw new Error('InvalidStateError')
                }
                return environmentWith(session)
            },
        ],
        [
            'a space the session refuses',
            (session) => {
                session.requestReferenceSpace = () => Promise.reject(new Error('NotSupportedError'))
                return environmentWith(session)
            },
        ],
    ]

    it.each(failingSetups)('fails on %s, leaving the session granted and open for the caller to end', async (_, environmentOf) => {
        const session = new FakeSession()
        const granted: XrSessionLike[] = []

        expect(await openSession(environmentOf(session), (opened) => granted.push(opened))).toEqual({ ok: false })
        expect(granted).toEqual([session])
        expect(session.endCalls).toBe(0)
    })
})
