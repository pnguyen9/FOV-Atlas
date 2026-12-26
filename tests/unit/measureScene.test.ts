import { describe, expect, it } from 'vitest'
import { answerTargets, cornerTarget, headPointingTarget, startTarget, targetLayout } from '../../src/lib/answerTargets'
import { degreesOf } from '../../src/lib/degrees'
import { identity } from './xrFixtures'
import { angleBetween, cross, dot, headDirection, normalized, straightAhead, upward, type Vector3 } from '../../src/lib/headFrame'
import { basisAround, lineHalfLength, MeasureScene, Mesh, messageCorners, sceneLook } from '../../src/lib/measureScene'
import { turnOf } from '../../src/lib/submission'

function cornersOf(mesh: Mesh): { position: Vector3; colour: number[] }[] {
    return Array.from({ length: mesh.count }, (_, corner) => ({
        position: {
            right: mesh.positions[corner * 3] ?? Number.NaN,
            up: mesh.positions[corner * 3 + 1] ?? Number.NaN,
            back: mesh.positions[corner * 3 + 2] ?? Number.NaN,
        },
        colour: Array.from(mesh.colours.slice(corner * 3, corner * 3 + 3)),
    }))
}

const white = [1, 1, 1]
const lineCorners = (mesh: Mesh) => cornersOf(mesh).filter((corner) => corner.colour.every((value, index) => value === white.at(index)))

describe('the dot and the line', () => {
    it('draws the dot apart from the line, and no line when there is nothing to ask', () => {
        const scene = new MeasureScene()

        scene.showProbe(null)
        expect(scene.line.count).toBe(0)
        expect(scene.dot.count).toBeGreaterThan(0)
        const reach = sceneLook.dotRadius + sceneLook.border + 0.05

        expect(cornersOf(scene.dot).every((corner) => angleBetween(corner.position, straightAhead) <= reach)).toBe(true)
    })

    it('puts a black border behind the line, all around it', () => {
        const scene = new MeasureScene()

        scene.showProbe({ eye: 'left', direction: 'left', angle: 50 })
        const corners = cornersOf(scene.line)
        const line = lineCorners(scene.line)
        const border = corners.slice(0, line.length)
        const heights = (part: typeof corners): number[] => part.map(({ position }) => normalized(position).up)

        expect(border.every(({ colour }) => colour.every((value) => value === 0))).toBe(true)
        expect(corners.slice(line.length, 2 * line.length)).toEqual(line)
        expect(Math.max(...heights(border))).toBeGreaterThan(Math.max(...heights(line)))
        expect(Math.min(...heights(border))).toBeLessThan(Math.min(...heights(line)))
    })

    it.each(['left', 'up', 'down-right'] as const)('keeps the border thin toward the dot, looking %s, so it is hardly seen before the line', (direction) => {
        const scene = new MeasureScene()

        scene.showProbe({ eye: 'left', direction, angle: 50 })
        const outward = headDirection(degreesOf(turnOf(direction)), 90)
        const angles = cornersOf(scene.line).map(({ position }) => degreesOf(Math.atan2(dot(position, outward), dot(position, straightAhead))))
        // Measured at the line's ends, a few thousandths of a degree off its middle.
        const [border, white] = [angles.slice(0, 6), angles.slice(6)]

        expect(Math.min(...white)).toBeCloseTo(50 - sceneLook.lineThickness / 2, 1)
        expect(Math.min(...white) - Math.min(...border)).toBeCloseTo(sceneLook.lineInnerBorder, 1)
        expect(Math.max(...border) - Math.max(...white)).toBeCloseTo(sceneLook.lineBorder, 1)
    })

    it('draws a straight line across its direction, centred on it at the probed angle', () => {
        const scene = new MeasureScene()

        scene.showProbe({ eye: 'left', direction: 'left', angle: 50 })
        const line = lineCorners(scene.line)

        expect(line).toHaveLength(6)
        const centre = headDirection(90, 50)
        const halfThickness = sceneLook.lineThickness / 2

        for (const { position } of line) {
            const unit = normalized(position)
            // Straight: every corner lies within half the thickness of one great circle through the centre.
            const across = cross(centre, headDirection(180, 90))

            expect(Math.abs(degreesOf(Math.asin(dot(unit, normalized(across)))))).toBeLessThan(halfThickness + 1e-4)
            // On the left, never nearer straight ahead than the centre (less half the thickness).
            expect(unit.right).toBeLessThan(0)
            expect(angleBetween(unit, straightAhead)).toBeGreaterThan(50 - halfThickness - 1e-4)
        }
        // Its ends lie a little further out than its centre.
        const furthest = Math.max(...line.map(({ position }) => angleBetween(normalized(position), straightAhead)))

        expect(furthest).toBeGreaterThan(50 + halfThickness)
        expect(furthest).toBeLessThan(52)
    })

    it('spans its direction’s share of turn far out, and never gets shorter than twice the minimum near straight ahead', () => {
        expect(lineHalfLength(90)).toBeCloseTo(sceneLook.lineHalfTurn, 6)
        expect(lineHalfLength(80)).toBeGreaterThan(sceneLook.minimumLineHalfLength)
        expect(lineHalfLength(5)).toBe(sceneLook.minimumLineHalfLength)
        const scene = new MeasureScene()

        scene.showProbe({ eye: 'right', direction: 'up-up-left', angle: 70 })
        const turns = lineCorners(scene.line).map(({ position }) => {
            const unit = normalized(position)

            return degreesOf(Math.atan2(-unit.right, unit.up))
        })
        const turn = degreesOf(turnOf('up-up-left'))

        expect(Math.max(...turns) - turn).toBeCloseTo(sceneLook.lineHalfTurn, 0)
        expect(turn - Math.min(...turns)).toBeCloseTo(sceneLook.lineHalfTurn, 0)
    })

    it('rebuilds only when the probe changes', () => {
        const scene = new MeasureScene()

        scene.showProbe({ eye: 'left', direction: 'up', angle: 40 })
        const { version } = scene.line

        scene.showProbe({ eye: 'left', direction: 'up', angle: 40 })
        expect(scene.line.version).toBe(version)
        scene.showProbe({ eye: 'left', direction: 'up', angle: 30 })
        expect(scene.line.version).toBe(version + 1)
        scene.showProbe(null)
        scene.showProbe(null)
        expect(scene.line.version).toBe(version + 2)
    })

    it('keeps every corner finite', () => {
        const scene = new MeasureScene()

        scene.showProbe({ eye: 'right', direction: 'down-down-right', angle: 1 })
        scene.placeTargets(answerTargets(identity))
        const drawnPositions = [...scene.line.positions.slice(0, scene.line.count * 3), ...scene.room.positions.slice(0, scene.room.count * 3)]

        expect(drawnPositions.every(Number.isFinite)).toBe(true)
    })
})

describe('the targets', () => {
    it('hangs the targets in the room frame, built once', () => {
        const scene = new MeasureScene()
        const targets = answerTargets(identity)

        scene.placeTargets(targets)
        const { version } = scene.room
        const corners = cornersOf(scene.room)

        expect(corners.some((corner) => angleBetween(normalized(corner.position), targets[0]?.direction ?? straightAhead) < targetLayout.radius + 0.1))
            .toBe(true)
        scene.showHighlight(null)
        expect(scene.room.version).toBe(version)
    })

    it('fills the ring of the highlighted target, rebuilding only that fill', () => {
        const scene = new MeasureScene()

        scene.placeTargets(answerTargets(identity))
        expect(scene.fill.count).toBe(0)
        scene.showHighlight({ action: 'yes', fill: 0.5 })
        const half = scene.fill.count

        expect(half).toBeGreaterThan(0)
        const { version } = scene.fill

        scene.showHighlight({ action: 'yes', fill: 0.501 })
        expect(scene.fill.version).toBe(version)
        scene.showHighlight({ action: 'yes', fill: 1 })
        expect(scene.fill.count).toBeGreaterThan(half)
        scene.showHighlight({ action: 'yes', fill: 0 })
        expect(scene.fill.count).toBe(0)
        scene.showHighlight({ action: 'head-pointing', fill: 1 })
        expect(scene.fill.count).toBe(0)
    })

    it('ticks the box of a ticked target', () => {
        const scene = new MeasureScene()

        scene.placeTargets([{ ...cornerTarget('still', 0), ticked: false }])
        const empty = scene.room.count

        scene.placeTargets([{ ...cornerTarget('still', 0), ticked: true }])
        expect(scene.room.count).toBeGreaterThan(empty)
    })

    it('draws a faint target dim and without its ring', () => {
        const scene = new MeasureScene()
        const reachOf = (faint: boolean): number => {
            scene.placeTargets([{ ...cornerTarget('bare', 0), faint }])
            return Math.max(...cornersOf(scene.room).map((corner) => angleBetween(normalized(corner.position), cornerTarget('bare', 0).direction)))
        }

        expect(reachOf(false)).toBeGreaterThan(targetLayout.backRadius)
        expect(reachOf(true)).toBeLessThan(targetLayout.backRadius - sceneLook.ringThickness)
        expect(cornersOf(scene.room).every((corner) => corner.colour.every((channel) => channel < 0.5))).toBe(true)
    })

    it.each([
        ['the offer of head pointing', headPointingTarget],
        ['Start', startTarget],
    ])('draws %s with its own symbol', (_, target) => {
        const scene = new MeasureScene()

        scene.placeTargets([target(identity)])
        expect(scene.room.count).toBeGreaterThan(0)
    })
})

describe('the pointer', () => {
    it('is a dot inside a ring around straight ahead, built once', () => {
        const scene = new MeasureScene()

        expect(scene.pointer.count).toBeGreaterThan(0)
        expect(scene.pointer.version).toBe(1)
        const reach = sceneLook.pointerRingRadius + sceneLook.border + 0.01

        expect(cornersOf(scene.pointer).every((corner) => angleBetween(normalized(corner.position), straightAhead) <= reach)).toBe(true)
    })
})

describe('Mesh', () => {
    it('grows to hold any number of corners', () => {
        const mesh = new Mesh()

        mesh.begin()

        for (let corner = 0; corner < 1000; corner += 1) mesh.corner(straightAhead, [1, 0, 0])
        mesh.end()
        expect(mesh.count).toBe(1000)
        expect(mesh.positions[999 * 3 + 2]).toBe(-1)
        expect(mesh.colours[999 * 3]).toBe(1)
    })
})

describe('messageCorners', () => {
    it('places the message above the dot, as wide as set', () => {
        const corners = messageCorners(4)

        expect(corners).toHaveLength(18)
        const points = Array.from({ length: 6 }, (_, corner) => ({
            right: corners[corner * 3] ?? 0,
            up: corners[corner * 3 + 1] ?? 0,
            back: corners[corner * 3 + 2] ?? 0,
        }))

        expect(points.every((point) => point.up > 0)).toBe(true)
        const across = Math.max(...points.map((point) => point.right / -point.back)) - Math.min(...points.map((point) => point.right / -point.back))

        expect(across).toBeCloseTo(2 * Math.tan((sceneLook.messageWidth / 2) * (Math.PI / 180)), 5)
    })
})

describe('basisAround', () => {
    it('leans its up toward the given up', () => {
        const basis = basisAround(straightAhead, upward)

        expect(basis.up).toEqual(upward)
        expect(basis.left.right).toBeCloseTo(-1, 9)
    })

    it('still finds a basis around a centre pointing straight up or along both references', () => {
        const aroundUp = basisAround(upward, upward)

        expect(Math.abs(aroundUp.up.back)).toBeCloseTo(1, 9)
        const aroundAhead = basisAround(straightAhead, straightAhead)

        expect(aroundAhead.up.right).toBeCloseTo(1, 9)
    })
})
