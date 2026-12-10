import { describe, expect, it } from 'vitest'
import { startLayout, targetLayout, type AnswerMode } from '../../src/lib/answerTargets'
import { identity, type Quaternion } from '../../src/lib/headFrame'
import { highlightOf, noPressArrived, noPressSeconds, startFlow, stepFlow, type FlowState } from '../../src/lib/measureFlow'
import { measureSteps, progressCount, startMeasure } from '../../src/lib/measureSession'
import { readRenderedViews } from '../../src/lib/renderedViews'
import { headTurned, readingsOf, straightHeadset } from './xrFixtures'

function flowIn(mode: AnswerMode): FlowState {
    const read = readRenderedViews(readingsOf(straightHeadset))

    if (!read.ok) throw new Error(read.error)
    return startFlow(startMeasure(measureSteps('principal', read)), mode)
}

const frame = (state: FlowState, head: Quaternion = identity, pulls: (Quaternion | null)[] = [], deltaSeconds = 0.1): FlowState =>
    stepFlow(state, { head, deltaSeconds, pulls })

function frames(state: FlowState, count: number, head: Quaternion = identity): FlowState {
    let current = state

    for (let frameIndex = 0; frameIndex < count; frameIndex += 1) current = frame(current, head)
    return current
}

const answers = (state: FlowState): number => state.progress.history.length
const actions = (state: FlowState): string[] => state.targets.map((target) => target.action)

const onStart = headTurned(0, -targetLayout.below)
const onYes = headTurned(targetLayout.sideways, -targetLayout.below)
const onNo = headTurned(-targetLayout.sideways, -targetLayout.below)
const onBack = headTurned(0, -targetLayout.backBelow)

/** The flow once the headset is put on: a first frame, then a small nod, which hangs Start below straight ahead. */
const worn = (mode: AnswerMode): FlowState => frame(frame(flowIn(mode)), headTurned(0, -5))

describe('starting with the head', () => {
    it('shows no Start target until the head has moved, as a headset lying on a desk', () => {
        const lying = frames(flowIn('head'), 50, onStart)

        expect(lying.stage).toBe('ready')
        expect(lying.targets).toEqual([])
        expect(actions(worn('head'))).toEqual(['start'])
    })

    it('starts once the head holds on Start until its ring fills; then hangs Yes and No from there', () => {
        const facingLeft = headTurned(60, 0)
        const shown = frame(frame(flowIn('head')), facingLeft)
        const almost = frames(shown, 9, headTurned(60, -targetLayout.below))

        expect(almost.stage).toBe('ready')
        expect(highlightOf(almost, [])?.fill).toBeCloseTo(0.9, 9)
        const started = frame(almost, headTurned(60, -targetLayout.below))

        expect(started.stage).toBe('asking')
        expect(actions(started)).toEqual(['yes', 'no'])
        // Yes hangs below and to the left of where the head faced when starting.
        const answered = frames(frame(started), 10, headTurned(60 + targetLayout.sideways, -targetLayout.below))

        expect(answers(answered)).toBe(1)
    })

    it('moves Start along when the wearer faces well away from it', () => {
        const shown = worn('head')
        const turned = frame(shown, headTurned(startLayout.followDegrees + 10, 0))

        expect(turned.targets).not.toBe(shown.targets)
        expect(frames(turned, 10, headTurned(startLayout.followDegrees + 10, -targetLayout.below)).stage).toBe('asking')
    })

    it('takes no trigger pulls in head mode', () => {
        expect(frame(worn('head'), identity, [onStart]).stage).toBe('ready')
    })

    it('shows Back once there is an answer to undo, undoes one answer with it, and hides it again', () => {
        const started = frame(frames(worn('head'), 10, onStart))

        expect(started.stage).toBe('asking')
        expect(answers(frames(started, 15, onBack))).toBe(0)
        const answered = frames(frames(started, 10, onNo), 1)

        expect(answers(answered)).toBe(1)
        expect(actions(answered)).toEqual(['yes', 'no', 'back'])
        const undone = frames(answered, 10, onBack)

        expect(answers(undone)).toBe(0)
        expect(actions(undone)).toEqual(['yes', 'no'])
        // Unchanged targets keep their identity, so the scene isn't rebuilt every frame.
        expect(frame(undone).targets).toBe(undone.targets)
    })

    it('takes no answer from looking at where a target would hang before starting', () => {
        const looking = frames(worn('head'), 15, onYes)

        expect(looking.stage).toBe('ready')
        expect(answers(looking)).toBe(0)
    })
})

describe('starting with the controller', () => {
    it('starts at once on a trigger pull pointing at Start, and hangs Yes and No', () => {
        const shown = worn('controller')
        const missed = frame(shown, identity, [identity, null])

        expect(missed.stage).toBe('ready')
        expect(missed.pressArrived).toBe(true)
        const started = frame(missed, identity, [onStart])

        expect(started.stage).toBe('asking')
        expect(actions(started)).toEqual(['yes', 'no'])
        expect(answers(started)).toBe(0)
    })

    it('ignores a pull at Start made with the head looking almost straight down', () => {
        expect(frame(worn('controller'), headTurned(0, -80), [onStart]).stage).toBe('ready')
    })

    it('takes no selection from the head held on Start', () => {
        expect(frames(worn('controller'), 30, onStart).stage).toBe('ready')
    })

    it('answers each pull in order by where its ray points, and goes back with Back', () => {
        const started = frame(worn('controller'), identity, [onStart])
        const answered = frame(started, identity, [onNo, onNo, onYes, identity])

        expect(answers(answered)).toBe(3)
        expect(actions(answered)).toEqual(['yes', 'no', 'back'])
        expect(answers(frame(answered, identity, [onBack]))).toBe(2)
    })

    it('ignores the head while answering', () => {
        const started = frame(worn('controller'), identity, [onStart])

        expect(answers(frames(started, 30, onYes))).toBe(0)
    })
})

describe('highlightOf', () => {
    it("fills the ring a controller's ray points at, full, and none when it points at no target", () => {
        const shown = worn('controller')

        expect(highlightOf(shown, [identity, onStart])).toEqual({ action: 'start', fill: 1 })
        expect(highlightOf(shown, [identity])).toBeNull()
        expect(highlightOf(shown, [])).toBeNull()
    })

    it('ignores controller rays in head mode', () => {
        expect(highlightOf(worn('head'), [onStart])).toBeNull()
    })
})

describe('when no trigger pull arrives', () => {
    const silent = (): FlowState => frames(flowIn('controller'), noPressSeconds * 10 + 1)

    it('tells after a while, and offers head pointing below where the head faces in place of Start', () => {
        expect(noPressArrived(frames(flowIn('controller'), noPressSeconds * 10 - 5))).toBe(false)
        const waited = silent()

        expect(noPressArrived(waited)).toBe(true)
        expect(actions(waited)).toEqual(['head-pointing'])
        expect(frame(waited).targets).toBe(waited.targets)
    })

    it('switches to the head when the offer is held, and asks at once with Yes and No', () => {
        const switched = frames(silent(), 10, onStart)

        expect(switched.mode).toBe('head')
        expect(switched.stage).toBe('asking')
        expect(actions(switched)).toEqual(['yes', 'no'])
        expect(noPressArrived(switched)).toBe(false)
        const answered = frames(frame(switched), 10, onYes)

        expect(answers(answered)).toBe(1)
    })

    it('withdraws the offer once any pull arrives, and shows Start again', () => {
        const heard = frame(frame(silent(), identity, [null]), headTurned(0, -5))

        expect(noPressArrived(heard)).toBe(false)
        expect(actions(heard)).toEqual(['start'])
        expect(frame(heard, identity, [onStart]).stage).toBe('asking')
    })

    it('waits for the head to face level before offering', () => {
        const lookingUp = frames(flowIn('controller'), noPressSeconds * 10 + 1, headTurned(0, 80))

        expect(noPressArrived(lookingUp)).toBe(true)
        expect(lookingUp.targets).toEqual([])
    })

    it('never tells in head mode', () => {
        expect(noPressArrived(frames(flowIn('head'), noPressSeconds * 10 + 1))).toBe(false)
    })
})

describe('the end of the measure', () => {
    it('takes no more answers once every edge is found, but still goes back', () => {
        let state = frame(worn('controller'), identity, [onStart])

        for (let count = 0; count < 400 && progressCount(state.progress).done < 16; count += 1) state = frame(state, identity, [onYes])
        expect(progressCount(state.progress).done).toBe(16)
        const finished = answers(state)

        expect(answers(frame(state, identity, [onYes]))).toBe(finished)
        expect(answers(frame(state, identity, [onBack]))).toBe(finished - 1)
    })
})
