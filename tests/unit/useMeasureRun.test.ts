// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createApp, defineComponent, h, inject, watch, type FunctionalComponent } from 'vue'
import { answerModeKey, type AnswerModeStorage } from '../../src/lib/answerModeMemory'
import { identity } from '../../src/lib/headFrame'
import { draftKey } from '../../src/pages/addMeasure/draftContext'
import { useMeasureRun, type MeasureRun } from '../../src/pages/measure/useMeasureRun'
import type { MeasureEnvironment, XrSystemLike } from '../../src/lib/xrSession'
import type { MeasureBrowser } from '../../src/state/measureBrowser'
import { provideAll, providedMeasureBrowser, providedMessages } from './visitState'
import {
    answerByHead,
    contradictingAnswers,
    environmentWith,
    FakeSession,
    frameViews,
    onHeadPointing,
    onNo,
    onYes,
    readyByController,
    readyByHead,
    straightHeadset,
} from './xrFixtures'

/** A storage holding its items in memory, as a browser's local storage would. */
function memoryStorage(): AnswerModeStorage & { readonly items: Map<string, string> } {
    const items = new Map<string, string>()

    return {
        items,
        getItem: (key) => items.get(key) ?? null,
        setItem: (key, value) => {
            items.set(key, value)
        },
    }
}

interface Hosted {
    readonly run: MeasureRun
    /** What a component below the run's host injects under `draftKey`. */
    readonly providedDraft: unknown
    readonly unmount: () => void
}

let hosts: Hosted[] = []

afterEach(() => {
    for (const host of hosts) host.unmount()
    hosts = []
})

/**
 * Runs the presenter in a bare host component, with `browser` and the English messages provided as
 * the app root provides them: it provides the draft to the components below it and ends with its host.
 */
function hosted(browser: MeasureBrowser, canvas: HTMLCanvasElement | null = document.createElement('canvas')): Hosted {
    const captured: { run: MeasureRun | null; providedDraft: unknown } = { run: null, providedDraft: null }
    const DraftReader: FunctionalComponent = () => {
        captured.providedDraft = inject(draftKey)
        return null
    }
    const Host = defineComponent({
        setup() {
            captured.run = useMeasureRun({ canvas: () => canvas })
            return () => h(DraftReader)
        },
    })
    const app = createApp(Host)

    provideAll(app, { ...providedMessages, ...providedMeasureBrowser(browser) })
    app.mount(document.createElement('div'))
    const { run, providedDraft } = captured

    if (run === null) throw new Error('the host did not set up')
    let mounted = true
    const unmount = (): void => {
        if (mounted) app.unmount()
        mounted = false
    }
    const host = { run, providedDraft, unmount }

    hosts.push(host)
    return host
}

let storage: ReturnType<typeof memoryStorage>

beforeEach(() => {
    storage = memoryStorage()
})

/** A browser with `xr` that draws in the headset through `environment`, remembering in `storage`. */
function fakeBrowser(xr: XrSystemLike | undefined, environment: MeasureEnvironment | null = null): MeasureBrowser {
    return { xr: () => Promise.resolve(xr), environmentOn: () => Promise.resolve(environment), answerModeStorage: () => storage }
}

/** A browser whose headset is driven by `session`. */
function browserWith(session: FakeSession, environment = environmentWith(session)): MeasureBrowser {
    return fakeBrowser(environment.xr, environment)
}

async function started(session: FakeSession, prepare: (run: MeasureRun) => void = () => undefined): Promise<Hosted> {
    const host = hosted(browserWith(session))

    await flushPromises()
    prepare(host.run)
    await host.run.start()
    return host
}

async function measuredAll(session: FakeSession, head = onYes, maskEvent: unknown = null): Promise<MeasureRun> {
    const { run } = await started(session)

    if (maskEvent !== null) session.dispatch('visibilitymaskchange', maskEvent)
    readyByHead(session)

    for (let answer = 0; answer < 400 && session.endCalls === 0; answer += 1) answerByHead(session, head)
    await flushPromises()
    return run
}

describe('useMeasureRun', () => {
    it('checks whether the browser reaches a headset', async () => {
        const { run: withoutXr } = hosted(fakeBrowser(undefined))

        expect(withoutXr.availability.value).toBe('checking')
        const { run: noHeadset } = hosted(fakeBrowser({ isSessionSupported: () => Promise.resolve(false), requestSession: vi.fn() }))
        const { run: available } = hosted(browserWith(new FakeSession()))

        await flushPromises()
        expect(withoutXr.availability.value).toBe('no-webxr')
        expect(noHeadset.availability.value).toBe('no-headset')
        expect(available.availability.value).toBe('available')
    })

    it('fails when there is no canvas to draw on, or the browser cannot draw in the headset', async () => {
        const browser = browserWith(new FakeSession())
        const { run: withoutCanvas } = hosted(browser, null)

        await withoutCanvas.start()
        expect(withoutCanvas.phase.value).toEqual({ kind: 'failed', reason: 'renderer-unavailable' })
        const { run: withoutRenderer } = hosted({ ...browser, environmentOn: () => Promise.resolve(null) })

        await withoutRenderer.start()
        expect(withoutRenderer.phase.value).toEqual({ kind: 'failed', reason: 'renderer-unavailable' })
    })

    it('fails when the headset gives the renderer no WebGL', async () => {
        const session = new FakeSession()
        const environment = environmentWith(session, {}, { createShader: () => null })
        const { run } = hosted(browserWith(session, environment))

        await run.start()
        expect(run.phase.value).toEqual({ kind: 'failed', reason: 'renderer-unavailable' })
    })

    it('goes from waiting for the headset, to Start, to asking, with the eye being measured', async () => {
        const session = new FakeSession()
        const { run } = await started(session)

        expect(run.phase.value).toEqual({ kind: 'measuring', update: null })
        expect(run.progress.value).toEqual({ kind: 'waiting' })
        session.frame(identity)
        expect(run.progress.value).toEqual({ kind: 'ready', mode: 'head' })
        readyByHead(session)
        expect(run.progress.value).toEqual({ kind: 'asking', done: 0, total: 16, eye: 'left' })
        expect(run.noPressArrived.value).toBe(false)
    })

    it('stops on request, and frames after the stop leave it stopped', async () => {
        const session = new FakeSession()
        const { run } = await started(session)

        readyByHead(session)
        run.stop()
        expect(run.phase.value).toEqual({ kind: 'stopped' })
        expect(session.endCalls).toBe(1)
        answerByHead(session, onYes)
        expect(run.phase.value).toEqual({ kind: 'stopped' })
        expect(run.progress.value).toEqual({ kind: 'waiting' })
    })

    it('fails when the headset gives one picture for both eyes', async () => {
        const session = new FakeSession()
        const { run } = await started(session)

        session.frame(identity, { views: frameViews(straightHeadset, identity).slice(0, 1) })
        expect(run.phase.value).toEqual({ kind: 'failed', reason: 'views-missing' })
    })

    it('finishes with the rendered field of view, the corner mask and the draft provided to the steps', async () => {
        const session = new FakeSession()
        const host = await started(session)

        session.dispatch('visibilitymaskchange', { indices: new Uint32Array(3) })
        readyByHead(session)

        for (let answer = 0; answer < 400 && session.endCalls === 0; answer += 1) answerByHead(session, onYes)
        await flushPromises()
        const { run } = host

        expect(run.phase.value.kind).toBe('finishing')
        expect(run.renderedRows.value).toEqual([
            { eye: 'left', ear: 54.8, nose: 42, up: 44, down: 52.9 },
            { eye: 'right', ear: 54.8, nose: 42, up: 44, down: 52.9 },
        ])
        expect(run.cornerMask.value).toBe('on')
        expect(run.leftOut.value).toEqual([])
        expect(run.keptNow.value?.tool).toBe('atlas')
        expect(host.providedDraft).toBe(run.draft)
        expect(run.draft.tool).toBe('atlas')
    })

    it('lists the optional directions whose answers never settled', async () => {
        const session = new FakeSession()
        const { run } = await started(session, (chosen) => {
            chosen.choice.value = 'all'
        })

        readyByHead(session)
        let contradicted = 0

        for (let answer = 0; answer < 1000 && session.endCalls === 0; answer += 1) {
            const current = run.progress.value
            // The second direction of the left eye, up-up-left, is answered so its edge never settles.
            const contradicting = current.kind === 'asking' && current.done === 1 && current.eye === 'left'

            answerByHead(session, contradicting ? contradictingAnswers[contradicted++ % contradictingAnswers.length] ?? onNo : onYes)
        }
        await flushPromises()
        expect(run.phase.value.kind).toBe('finishing')
        expect(run.leftOut.value).toEqual([{ eye: 'left', direction: 'up-up-left' }])
    })

    it('reports the count without an eye as the last answer finishes the measure', async () => {
        const session = new FakeSession()
        const { run } = await started(session)
        const seen: unknown[] = []

        watch(run.progress, (progress) => seen.push(progress), { flush: 'sync' })
        readyByHead(session)

        for (let answer = 0; answer < 400 && session.endCalls === 0; answer += 1) answerByHead(session, onYes)
        expect(seen.at(-2)).toEqual({ kind: 'asking', done: 16, total: 16, eye: null })
        expect(run.phase.value.kind).toBe('finishing')
    })

    it('reports no corner mask and nothing to keep before a measure', async () => {
        const run = await measuredAll(new FakeSession(), onNo)

        expect(run.cornerMask.value).toBe('unknown')
        const { run: fresh } = hosted(browserWith(new FakeSession()))

        expect(fresh.keptNow.value).toBeNull()
        expect(fresh.renderedRows.value).toEqual([])
        expect(fresh.leftOut.value).toEqual([])
    })

    it('discards the finished measure and empties the draft', async () => {
        const run = await measuredAll(new FakeSession())

        run.discard()
        expect(run.phase.value).toEqual({ kind: 'ready' })
        expect(run.keptNow.value).toBeNull()
        expect(run.draft.tool).toBeNull()
    })

    it('measures sixteen directions per eye when chosen', async () => {
        const session = new FakeSession()
        const { run } = await started(session, (chosen) => {
            chosen.choice.value = 'all'
        })

        readyByHead(session)
        expect(run.progress.value).toEqual({ kind: 'asking', done: 0, total: 32, eye: 'left' })
    })

    it('estimates the time of each choice from the answer mode', async () => {
        const { run } = hosted(browserWith(new FakeSession()))

        expect(run.choiceOptions.value).toEqual([
            { value: 'principal', directionsPerEye: 8, minutes: 6 },
            { value: 'all', directionsPerEye: 16, minutes: 11 },
        ])
        run.mode.value = 'controller'
        await flushPromises()
        expect(run.choiceOptions.value[0]).toEqual({ value: 'principal', directionsPerEye: 8, minutes: 5 })
    })

    it('remembers the answer mode, and starts with the remembered one', async () => {
        const first = hosted(browserWith(new FakeSession()))

        expect(first.run.mode.value).toBe('head')
        first.run.mode.value = 'controller'
        await flushPromises()
        expect(storage.items.get(answerModeKey)).toBe('controller')
        const second = hosted(browserWith(new FakeSession()))

        expect(second.run.mode.value).toBe('controller')
    })

    it('starts with controller answers when chosen', async () => {
        const session = new FakeSession()
        const { run } = await started(session, (chosen) => {
            chosen.mode.value = 'controller'
        })

        session.frame(identity)
        expect(run.progress.value).toEqual({ kind: 'ready', mode: 'controller' })
        readyByController(session)
        expect(run.progress.value).toEqual({ kind: 'asking', done: 0, total: 16, eye: 'left' })
    })

    it('flags missing trigger pulls, and remembers a switch to the head made inside the headset', async () => {
        const session = new FakeSession()
        const { run } = await started(session, (chosen) => {
            chosen.mode.value = 'controller'
        })

        await flushPromises()
        expect(storage.items.get(answerModeKey)).toBe('controller')

        for (let frame = 0; frame < 210; frame += 1) session.frame(identity)
        expect(run.noPressArrived.value).toBe(true)

        for (let frame = 0; frame < 10; frame += 1) session.frame(onHeadPointing)
        expect(run.noPressArrived.value).toBe(false)
        expect(run.progress.value).toEqual({ kind: 'asking', done: 0, total: 16, eye: 'left' })
        expect(run.mode.value).toBe('head')
        await flushPromises()
        expect(storage.items.get(answerModeKey)).toBe('head')
    })

    it('ends the headset session when its host goes away', async () => {
        const session = new FakeSession()
        const host = await started(session)

        host.unmount()
        expect(session.endCalls).toBe(1)
    })

    it('opens no session when its host goes away while the drawing code loads', async () => {
        const session = new FakeSession()
        const requestSession = vi.fn(() => Promise.resolve(session))
        const environment = environmentWith(session, { requestSession })
        let loadDrawing: (loaded: MeasureEnvironment) => void = () => undefined
        const host = hosted({
            ...browserWith(session, environment),
            environmentOn: () =>
                new Promise((resolve) => {
                    loadDrawing = resolve
                }),
        })
        const starting = host.run.start()

        host.unmount()
        loadDrawing(environment)
        await starting
        expect(requestSession).not.toHaveBeenCalled()
    })

    it('ends a session that opens after its host went away', async () => {
        const session = new FakeSession()
        let openSession: (opened: FakeSession) => void = () => undefined
        const environment = environmentWith(session, {
            requestSession: () =>
                new Promise((resolve) => {
                    openSession = resolve
                }),
        })
        const host = hosted(browserWith(session, environment))
        const starting = host.run.start()

        await flushPromises()
        host.unmount()
        expect(session.endCalls).toBe(0)
        openSession(session)
        await starting
        expect(session.endCalls).toBe(1)
    })
})
