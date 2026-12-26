import { describe, expect, it } from 'vitest'
import { startLayout, targetLayout, type AnswerMode } from '../../src/lib/answerTargets'
import type { Quaternion } from '../../src/lib/headFrame'
import { highlightOf, noPressArrived, noPressSeconds, startFlow, stepFlow, type FlowState } from '../../src/lib/measureFlow'
import { recordedBackground } from '../../src/lib/measureBackground'
import { measureSteps, progressCount, startMeasure } from '../../src/lib/measureSession'
import { readRenderedViews } from '../../src/lib/renderedViews'
import { headAt, headTurned, onBackground, onStill, readingsOf, straightHeadset, identity } from './xrFixtures'

function flowIn(mode: AnswerMode): FlowState {
    const read = readRenderedViews(readingsOf(straightHeadset))

    if (!read.ok) throw new Error(read.error)
    return startFlow(startMeasure(measureSteps('principal', read)), mode)
}

const frame = (state: FlowState, head: Quaternion = identity, pulls: (Quaternion | null)[] = [], deltaSeconds = 0.1): FlowState =>
    stepFlow(state, { head: headAt(head), deltaSeconds, pulls })

function frames(state: FlowState, count: number, head: Quaternion = identity): FlowState {
    let current = state

    for (let frameIndex = 0; frameIndex < count; frameIndex += 1) current = frame(current, head)
    return current
}

const answers = (state: FlowState): number => state.progress.history.length
/** The targets shown besides the one picking the background, which hangs beside any. */
const actions = (state: FlowState): string[] => state.targets.map((target) => target.action).filter((action) => action !== 'background')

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

describe('the background', () => {
    const shownActions = (state: FlowState): string[] => state.targets.map((target) => target.action)
    const started = (): FlowState => frame(worn('controller'), identity, [onStart])

    it('starts on black, and goes through every scene and back to black before the questions', () => {
        let state = worn('controller')
        const seen = [state.background.choice]

        for (let pull = 0; pull < 5; pull += 1) {
            state = frame(state, identity, [onBackground])
            seen.push(state.background.choice)
        }
        expect(seen).toEqual(['black', 'void', 'room', 'cockpit', 'car', 'black'])
        expect(state.stage).toBe('ready')
    })

    it('changes once per hold of the head', () => {
        const shown = worn('head')
        const held = frames(shown, 40, onBackground)

        expect(held.background.choice).toBe('void')
        expect(frames(frame(held), 10, onBackground).background.choice).toBe('room')
    })

    it('offers the box only over a scene, and ticks and unticks it', () => {
        const black = started()

        expect(shownActions(black)).toEqual(['yes', 'no', 'background'])
        const over = frame(black, identity, [onBackground])

        expect(shownActions(over)).toEqual(['yes', 'no', 'background', 'still'])
        expect(over.targets.at(-1)?.ticked).toBe(false)
        const still = frame(over, identity, [onStill])

        expect(still.background.still).toBe(true)
        expect(still.targets.at(-1)?.ticked).toBe(true)
        expect(frame(still).targets).toBe(still.targets)
        expect(frame(still, identity, [onStill]).background.still).toBe(false)
    })

    it('leaves the scene alone in view before the questions, with one faint target bringing the rest back', () => {
        const black = worn('controller')

        expect(shownActions(black)).not.toContain('bare')
        const over = frame(black, identity, [onBackground])
        const shown = frame(over)

        expect(shownActions(shown)).toEqual(['start', 'background', 'still', 'bare'])
        const bare = frame(frame(shown, identity, [onBack]))

        expect(shownActions(bare)).toEqual(['bare'])
        expect(bare.targets[0]?.faint).toBe(true)
        expect(frame(bare, identity, [onStart, onBackground, onStill])).toMatchObject({ stage: 'ready', background: bare.background })
        const back = frame(frame(bare, identity, [onBack]))

        expect(back.targets).toEqual(shown.targets)
        expect(shownActions(frame(frame(back, identity, [onStart])))).not.toContain('bare')
    })

    it('shows everything again when another background is picked in the frame that hides the rest', () => {
        const over = frame(frame(worn('controller'), identity, [onBackground]))
        const both = frame(over, identity, [onBack, onBackground])

        expect(both.background).toMatchObject({ choice: 'room', bare: false })
        expect(shownActions(frame(both))).toContain('start')
    })

    it('hides and brings back with the head, the faint target staying put until the wearer faces well away', () => {
        const over = frame(frames(worn('head'), 10, onBackground))
        const held = frames(over, 40, onBack)

        expect(held.background.bare).toBe(true)
        const looking = frame(held, headTurned(startLayout.followDegrees - 5, 0))

        expect(looking.targets).toBe(held.targets)
        const away = startLayout.followDegrees + 10
        const followed = frame(looking, headTurned(away, 0))

        expect(shownActions(followed)).toEqual(['bare'])
        expect(frames(followed, 10, headTurned(away, -targetLayout.backBelow)).background.bare).toBe(false)
    })

    it('answers nothing, and is recorded only once a question is answered over a scene', () => {
        const over = frame(started(), identity, [onBackground])

        expect(answers(over)).toBe(0)
        expect(recordedBackground(over.background)).toBe('black')
        expect(recordedBackground(frame(over, identity, [onYes]).background)).toBe('scene')
        const backOnBlack = frame(frame(over, identity, [onBackground, onBackground, onBackground, onBackground]), identity, [onYes])

        expect(backOnBlack.background.choice).toBe('black')
        expect(recordedBackground(backOnBlack.background)).toBe('black')
    })

    it('leaves every target where it hangs once the scene is still, so the head still answers and unticks the box', () => {
        const asking = frame(frames(worn('head'), 10, onStart))
        const over = frame(frames(asking, 10, onBackground))
        const still = frame(frames(over, 10, onStill))
        const directionsOf = (state: FlowState) => state.targets.map((target) => target.direction)

        expect(still.background.still).toBe(true)
        expect(directionsOf(still)).toEqual(directionsOf(over))
        const answered = frame(frames(still, 10, onYes))

        expect(answers(answered)).toBe(1)
        expect(frame(frames(answered, 10, onStill)).background.still).toBe(false)
        expect(frame(frames(answered, 10, onBack)).progress.history).toHaveLength(0)
    })

    it('places a scene around the head, facing the way the targets hang, and anew at Start', () => {
        const place = { right: 0.2, up: 0.1, back: -0.3 }
        const shown = stepFlow(worn('controller'), { head: headAt(onBackground, place), deltaSeconds: 0.1, pulls: [onBackground] })

        expect(shown.background.anchor.position).toEqual(place)
        expect(shown.background.anchor.facing).toBeCloseTo(0, 9)
        const begun = stepFlow(shown, { head: headAt(headTurned(10, 0)), deltaSeconds: 0.1, pulls: [onStart] })

        expect(begun.stage).toBe('asking')
        expect(begun.background.anchor.facing).toBeCloseTo(10, 6)
        expect(begun.background.choice).toBe('void')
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
