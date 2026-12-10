import { describe, expect, it } from 'vitest'
import {
    answerTargets,
    facesLevel,
    followingStartTarget,
    headPointingTarget,
    isCommand,
    notWorn,
    pointedAction,
    pulledActions,
    restingHold,
    ringFill,
    startLayout,
    startTarget,
    targetLayout,
    updateHold,
    updateWorn,
    type HoldState,
} from '../../src/lib/answerTargets'
import { identity } from '../../src/lib/headFrame'
import { headTurned } from './xrFixtures'

describe('answerTargets', () => {
    it('hangs Yes to the left and No to the right, below where the wearer faced', () => {
        const targets = answerTargets(identity)
        const yes = targets.find((target) => target.action === 'yes')
        const no = targets.find((target) => target.action === 'no')

        expect(yes?.direction.right).toBeLessThan(0)
        expect(no?.direction.right).toBeGreaterThan(0)
        expect(yes?.direction.up).toBeLessThan(0)
    })

    it('hangs a smaller Back target further down between them, apart from both', () => {
        const targets = answerTargets(identity)
        const back = targets.find((target) => target.action === 'back')

        expect(back?.radius).toBeLessThan(targetLayout.radius)
        expect(pointedAction(headTurned(0, -targetLayout.backBelow), targets)).toBe('back')
        expect(pointedAction(headTurned(0, -targetLayout.backBelow + targetLayout.backRadius + 1), targets)).toBeNull()
        expect(pointedAction(headTurned(targetLayout.sideways, -targetLayout.below), targets)).toBe('yes')
    })

    it('follows where the wearer faced when ready, not how the head was tilted', () => {
        const targets = answerTargets(headTurned(90, 30))

        expect(pointedAction(headTurned(90 + targetLayout.sideways, -targetLayout.below), targets)).toBe('yes')
        expect(pointedAction(headTurned(90 - targetLayout.sideways, -targetLayout.below), targets)).toBe('no')
    })

    it('offers head pointing straight below where the wearer faces, away from both answers', () => {
        const offer = headPointingTarget(headTurned(40, 10))

        expect(pointedAction(headTurned(40, -targetLayout.below), [offer])).toBe('head-pointing')
        expect(pointedAction(headTurned(40, -targetLayout.below), answerTargets(headTurned(40, 10)))).toBeNull()
    })
})

describe('pointedAction', () => {
    const targets = answerTargets(identity)

    it('finds the target the head points at, within its ring', () => {
        expect(pointedAction(headTurned(targetLayout.sideways, -targetLayout.below), targets)).toBe('yes')
        expect(pointedAction(headTurned(targetLayout.sideways + 4, -targetLayout.below + 2), targets)).toBe('yes')
        expect(pointedAction(headTurned(-targetLayout.sideways, -targetLayout.below), targets)).toBe('no')
    })

    it('finds nothing while the head looks ahead or elsewhere', () => {
        expect(pointedAction(identity, targets)).toBeNull()
        expect(pointedAction(headTurned(0, -targetLayout.below), targets)).toBeNull()
        expect(pointedAction(headTurned(targetLayout.sideways + 9, -targetLayout.below), targets)).toBeNull()
        expect(pointedAction(identity, [])).toBeNull()
    })
})

describe('updateHold', () => {
    it('answers once the head has stayed on a target long enough', () => {
        let hold: HoldState = restingHold
        let chosen = null

        for (let frame = 0; frame < 9; frame += 1) ({ hold, chosen } = updateHold(hold, 'yes', 0.1))
        expect(chosen).toBeNull()
        expect(ringFill(hold, 'yes')).toBeCloseTo(0.9, 9)
        expect(ringFill(hold, 'no')).toBe(0)
        ;({ hold, chosen } = updateHold(hold, 'yes', 0.1))
        expect(chosen).toBe('yes')
        expect(hold.armed).toBe(false)
    })

    it('starts over when the head moves to the other target or away', () => {
        const half = updateHold(restingHold, 'yes', 0.6).hold

        expect(updateHold(half, 'no', 0.5)).toEqual({ hold: { armed: true, action: 'no', heldSeconds: 0.5 }, chosen: null })
        expect(updateHold(half, null, 0.5)).toEqual({ hold: restingHold, chosen: null })
    })

    it('answers only once until the head leaves the targets', () => {
        const answered = updateHold(restingHold, 'no', 2)

        expect(answered.chosen).toBe('no')
        const still = updateHold(answered.hold, 'no', 2)

        expect(still.chosen).toBeNull()
        const away = updateHold(still.hold, null, 0.1)

        expect(away.hold.armed).toBe(true)
    })

    it('never counts time going backward', () => {
        expect(updateHold(restingHold, 'yes', -5).hold.heldSeconds).toBe(0)
        expect(ringFill({ armed: true, action: 'yes', heldSeconds: 5 }, 'yes')).toBe(1)
    })
})

describe('isCommand', () => {
    it('tells answers and going back from the other targets', () => {
        expect(['yes', 'no', 'back'].every((action) => isCommand(action as 'yes'))).toBe(true)
        expect(isCommand('start')).toBe(false)
        expect(isCommand('head-pointing')).toBe(false)
    })
})

describe('startTarget', () => {
    it('hangs Start straight below where the wearer faces, apart from where Yes and No will hang', () => {
        const start = startTarget(headTurned(40, 10))

        expect(pointedAction(headTurned(40, -targetLayout.below), [start])).toBe('start')
        expect(pointedAction(headTurned(40 + targetLayout.sideways, -targetLayout.below), [start])).toBeNull()
    })
})

describe('followingStartTarget', () => {
    it('places Start below where the wearer faces, and keeps it while they face its way', () => {
        const placed = followingStartTarget(null, headTurned(10, 0))

        expect(placed).toEqual(startTarget(headTurned(10, 0)))
        expect(followingStartTarget(placed, headTurned(10 + startLayout.followDegrees - 1, -20))).toBe(placed)
        expect(followingStartTarget(placed, headTurned(10 - startLayout.followDegrees + 1, 0))).toBe(placed)
    })

    it('follows the wearer once they face well to its side, across the turn from left to right behind them', () => {
        const placed = followingStartTarget(null, headTurned(170, 0))

        expect(followingStartTarget(placed, headTurned(-170, 0))).toBe(placed)
        const followed = followingStartTarget(placed, headTurned(170 - startLayout.followDegrees - 1, 0))

        expect(followed).toEqual(startTarget(headTurned(170 - startLayout.followDegrees - 1, 0)))
    })

    it('places or moves nothing while the head looks almost straight up or down', () => {
        expect(followingStartTarget(null, headTurned(0, 80))).toBeNull()
        const placed = followingStartTarget(null, identity)

        expect(followingStartTarget(placed, headTurned(90, -80))).toBe(placed)
    })
})

describe('facesLevel', () => {
    it('needs the head within the steepest pitch that still faces a clear way', () => {
        expect(facesLevel(headTurned(0, -80))).toBe(false)
        expect(facesLevel(headTurned(170, startLayout.maximumPitch - 1))).toBe(true)
    })
})

describe('updateWorn', () => {
    it('never counts a headset as worn while it has not moved, as one lying on a desk', () => {
        let state = notWorn

        for (let frame = 0; frame < 50; frame += 1) state = updateWorn(state, headTurned(0, -targetLayout.below))
        expect(state.moved).toBe(false)
        expect(updateWorn(state, headTurned(startLayout.wornDegrees / 2, -targetLayout.below)).moved).toBe(false)
    })

    it('counts it as worn once the head has moved, for good', () => {
        const moved = updateWorn(updateWorn(notWorn, identity), headTurned(startLayout.wornDegrees + 0.5, 0))

        expect(moved.moved).toBe(true)
        expect(updateWorn(moved, identity)).toBe(moved)
    })
})

describe('pulledActions', () => {
    const targets = answerTargets(identity)

    it('selects, pull by pull and in order, the target each ray points at', () => {
        const onYes = headTurned(targetLayout.sideways, -targetLayout.below)
        const onNo = headTurned(-targetLayout.sideways, -targetLayout.below)

        expect(pulledActions([onYes, onNo, onYes], targets)).toEqual(['yes', 'no', 'yes'])
    })

    it('selects nothing for a ray pointing away from every target, or a ray that was lost', () => {
        expect(pulledActions([identity, null], targets)).toEqual([])
        expect(pulledActions([], targets)).toEqual([])
    })
})
