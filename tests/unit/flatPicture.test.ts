import { describe, expect, it } from 'vitest'
import { isFlatPicture, pictureEdges, pictureOutline, pictureVertical, type OutlinePoint } from '../../src/lib/flatPicture'

const quarterTurn = Math.PI / 2

/** The outline point nearest a turn, as the radar would draw it on that spoke. */
function pointNear(points: readonly OutlinePoint[], turn: number): OutlinePoint | undefined {
    const distance = (point: OutlinePoint): number => Math.abs(Math.atan2(Math.sin(point.turn - turn), Math.cos(point.turn - turn)))

    return [...points].sort((first, second) => distance(first) - distance(second))[0]
}

describe('pictureOutline', () => {
    const square = { left: 45, right: 45, up: 45, down: 45 }

    it('passes through each edge on its spoke and bends out toward the corners', () => {
        const points = pictureOutline(square, 0, 'left') ?? []

        expect(points).toHaveLength(64)
        expect(pointNear(points, 0)?.degrees).toBeCloseTo(45)
        expect(pointNear(points, quarterTurn)?.degrees).toBeCloseTo(45)
        expect(pointNear(points, Math.PI)?.degrees).toBeCloseTo(45)
        expect(pointNear(points, -quarterTurn)?.degrees).toBeCloseTo(45)
        expect(Math.max(...points.map((point) => point.degrees))).toBeCloseTo((Math.atan(Math.SQRT2) * 180) / Math.PI)
    })

    it('keeps the stored edges of a picture turned outward', () => {
        const edges = { left: 70, right: 30, up: 48, down: 48 }
        const left = pictureOutline(edges, 15, 'left') ?? []

        expect(pointNear(left, quarterTurn)?.degrees).toBeCloseTo(70)
        expect(pointNear(left, -quarterTurn)?.degrees).toBeCloseTo(30)
        expect(pointNear(left, 0)?.degrees).toBeCloseTo(48, 0)
        const right = pictureOutline({ ...edges, left: 30, right: 70 }, 15, 'right') ?? []

        expect(pointNear(right, -quarterTurn)?.degrees).toBeCloseTo(70)
        expect(pointNear(right, quarterTurn)?.degrees).toBeCloseTo(30)
        expect(Math.max(...right.map((point) => point.degrees))).toBeLessThan(180)
    })

    it.each([
        ['an edge at a right angle from the picture’s centre', { ...square, up: 90 }, 0],
        ['an outer edge past what a flat picture reaches', { ...square, left: 120 }, 10],
        ['edges that leave no picture', { ...square, left: 10, right: -20 }, 0],
        ['a top below the bottom', { ...square, up: -50 }, 0],
    ])('refuses %s', (_description, edges, turn) => {
        expect(pictureOutline(edges, turn, 'left')).toBeNull()
    })
})

describe('isFlatPicture', () => {
    const edges = { left: 70, right: 30, up: 48, down: 48 }

    it('accepts edges within a quarter turn of the picture’s centre, the turn taken into account', () => {
        expect(isFlatPicture(edges, 0, 'left')).toBe(true)
        expect(isFlatPicture({ ...edges, left: 115 }, 30, 'left')).toBe(true)
        expect(isFlatPicture({ ...edges, left: 30, right: 115 }, 30, 'right')).toBe(true)
    })

    it.each([
        ['a top at a right angle', { ...edges, up: 90 }, 0, 'left'],
        ['a bottom past a right angle', { ...edges, down: 95 }, 0, 'right'],
        ['an outer edge a quarter turn from the turned picture’s centre', { ...edges, left: 120 }, 30, 'left'],
        ['an outer edge past it, right eye', { ...edges, right: 130 }, 30, 'right'],
        ['an inner edge pushed past it by the turn', { ...edges, right: 70 }, 25, 'left'],
    ] as const)('refuses %s', (_description, angles, turn, eye) => {
        expect(isFlatPicture(angles, turn, eye)).toBe(false)
    })
})

describe('pictureEdges', () => {
    it('turns head angles back to each picture’s own, mirrored between eyes', () => {
        const edges = { left: 60, right: 40, up: 45, down: 45 }

        expect(pictureEdges(edges, 10, 'left')).toMatchObject({ left: 50, right: 50 })
        expect(pictureEdges(edges, 10, 'right')).toMatchObject({ left: 70, right: 30 })
        expect(pictureEdges(edges, 10, 'left').up).toBeCloseTo(pictureVertical(45, 10))
        expect(pictureVertical(45, 0)).toBeCloseTo(45)
        expect(pictureVertical(45, 10)).toBeGreaterThan(45)
    })
})
