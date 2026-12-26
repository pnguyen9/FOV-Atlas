import { describe, expect, it } from 'vitest'
import { radialScale } from '../../src/lib/radarGeometry'
import { angleFromAhead, clipPolygon, clipSegment, project, sceneOf, scenePath, sceneShapes, type Point3, viewLimitDegrees } from '../../src/lib/scene'

const scale = radialScale(90)

describe('project', () => {
    it('puts straight ahead in the centre and turns into distance from it', () => {
        expect(project([0, 0, 5], scale)).toEqual([0, -0])
        const [right, level] = project([1, 0, 0], scale)

        expect(right).toBeCloseTo(scale(90))
        expect(level).toBeCloseTo(0)
        const [across, up] = project([0, 1, 1], scale)

        expect(across).toBeCloseTo(0)
        expect(up).toBeCloseTo(-scale(45))
        expect(Math.hypot(...project([0, 0, -1], scale))).toBeCloseTo(scale(viewLimitDegrees))
    })
})

describe('clipping', () => {
    const nearlyBehind: Point3 = [0.001, 0, -1]

    it('keeps shapes reaching past 90° whole', () => {
        expect(clipPolygon([[1, 0, 1], [1, 0, -1], [0, 1, -1]])).toHaveLength(3)
        expect(clipSegment([1, 0, 1], [1, 0, -1])).toEqual([[1, 0, 1], [1, 0, -1]])
    })
    it('cuts shapes just short of straight behind', () => {
        const cut = clipPolygon([[1, 0, -1], nearlyBehind, [0, 1, -1]])

        expect(cut).toHaveLength(4)
        expect(cut.every((point) => angleFromAhead(point) <= viewLimitDegrees)).toBe(true)
        expect(angleFromAhead(cut[1] ?? [0, 0, 1])).toBeCloseTo(viewLimitDegrees, 2)
        const [start, end] = clipSegment(nearlyBehind, [1, 0, 0]) ?? []

        expect(angleFromAhead(start ?? [0, 0, 1])).toBeCloseTo(viewLimitDegrees, 2)
        expect(end).toEqual([1, 0, 0])
        expect(angleFromAhead(clipSegment([1, 0, 0], nearlyBehind)?.[1] ?? [0, 0, 1])).toBeCloseTo(viewLimitDegrees, 2)
    })
    it('drops shapes wholly past the limit', () => {
        expect(clipPolygon([nearlyBehind, [0, 0.001, -1], [-0.001, 0, -1]])).toEqual([])
        expect(clipSegment(nearlyBehind, [0, 0.001, -1])).toBeNull()
    })
})

describe('scenePath', () => {
    it('draws an edge reaching past 90° to its full angle', () => {
        const wide = radialScale(180)
        const path = scenePath([[1, 0, 1], [1, 0, -1]], false, wide)
        const last = path.split('L').at(-1)?.split(',').map(Number) ?? []

        expect(Math.hypot(last[0] ?? 0, last[1] ?? 0)).toBeCloseTo(wide(135), 0)
    })

    it('splits long edges to follow their curve', () => {
        const open = scenePath([[-1, 0, 1], [1, 0, 1]], false, scale)

        expect(open.split('L').length).toBeGreaterThan(50)
        expect(open.endsWith('Z')).toBe(false)
        expect(scenePath([[0, 0, 1], [0.001, 0, 1], [0, 0.001, 1]], true, scale)).toMatch(/^M.*Z$/)
    })
})

describe('scenes', () => {
    const voidScene = sceneOf('void')

    if (voidScene.kind !== 'sketch') throw new Error('The grid void is a sketch')
    it('projects the sketched scene', () => {
        const shapes = sceneShapes(voidScene, scale)

        expect(shapes.length).toBeGreaterThan(10)
        expect(voidScene).toMatchObject({ kind: 'sketch', id: 'void' })
    })
    it('draws lines without fill and areas with one', () => {
        const shapes = sceneShapes(voidScene, scale)

        expect(shapes.some((shape) => shape.fill === 'none' && shape.strokeOpacity === 0.7)).toBe(true)
        expect(shapes.some((shape) => shape.fill !== 'none' && shape.stroke === undefined)).toBe(true)
    })
    it('sketches the living room and shows the cockpit as a photo', () => {
        const room = sceneOf('room')

        if (room.kind !== 'sketch') throw new Error('The living room is a sketch')
        expect(room.id).toBe('room')
        expect(sceneShapes(room, scale).some((shape) => shape.fill !== 'none' && shape.stroke === '#fafafa')).toBe(true)
        expect(sceneOf('cockpit')).toMatchObject({ kind: 'photo', id: 'cockpit', photo: 'scenes/cockpit.webp' })
    })
    it('shows the car as a view of its 3D model', () => {
        expect(sceneOf('car')).toMatchObject({ kind: 'model', id: 'car', photo: 'scenes/car.webp', model: 'scenes/car.bin' })
    })
})
