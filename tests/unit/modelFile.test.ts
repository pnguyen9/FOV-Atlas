import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { modelLimits, parseModel } from '../../src/lib/modelFile'
import { modelBytes, type ModelParts } from './modelFixture'

describe('parseModel', () => {
    it('reads positions in metres, colours and picture places as shares, and triangles', () => {
        const model = parseModel(modelBytes({ surroundings: { reach: 500 } }))

        expect(Array.from(model?.surroundings.positions ?? [])).toEqual([500, 0, 0, 0, 500, 0, 0, 0, -500])
        expect(Array.from(model?.body.positions ?? [])).toEqual([2, 0, 0, 0, 2, 0, 0, 0, -2])
        expect(Array.from(model?.body.colours ?? [])).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1])
        expect(Array.from(model?.body.triangles ?? [])).toEqual([0, 1, 2])
        expect(Array.from(model?.pictured.corners ?? [])).toEqual([2, 0, 0, 0, 2, 0, 0, 0, -2])
        expect(Array.from(model?.pictured.spots ?? [])).toEqual([0, 0, 1, 0, 0, 1])
    })

    const outside = [-32768, 0, 0, 0, 0, 0, 0, 0, 0]

    it.each<[string, Partial<ModelParts>]>([
        ['another mark', { mark: 'FAM2' }],
        ['bytes left over', { extra: 1 }],
        ['no corners', { body: { corners: 0, positions: [], colours: [] } }],
        ['no triangles', { surroundings: { triangles: 0, order: [] } }],
        ['no pictured triangles', { pictured: { triangles: 0, positions: [], spots: [] } }],
        ['more corners than a corner number can tell apart', { body: { corners: modelLimits.corners + 1 } }],
        ['too many triangles', { body: { triangles: modelLimits.triangles + 1 } }],
        ['too many pictured triangles', { pictured: { triangles: modelLimits.picturedTriangles + 1 } }],
        ['fewer corners than it counts', { body: { corners: 60_000 } }],
        ['fewer pictured triangles than it counts', { pictured: { triangles: 2 } }],
        ['a reach of zero', { surroundings: { reach: 0 } }],
        ['a reach below zero', { body: { reach: -2 } }],
        ['a reach that is no number', { body: { reach: Number.NaN } }],
        ['an endless reach', { pictured: { reach: Number.POSITIVE_INFINITY } }],
        ['a reach past the limit', { surroundings: { reach: modelLimits.reach * 2 } }],
        ['a position past the reach', { body: { positions: outside } }],
        ['a pictured position past the reach', { pictured: { positions: outside } }],
        ['a triangle with a corner that is not there', { body: { order: [0, 1, 3] } }],
    ])('refuses a file with %s', (_, parts) => {
        expect(parseModel(modelBytes(parts))).toBeNull()
    })

    it('refuses a file cut short anywhere', () => {
        const whole = modelBytes()

        for (let length = 0; length < whole.byteLength; length += 1) expect(parseModel(whole.slice(0, length))).toBeNull()
        expect(parseModel(whole)).not.toBeNull()
    })

    it('reads the car the site serves, the driver’s eyes well inside it', () => {
        const file = readFileSync('public/scenes/car.bin')
        const model = parseModel(new Uint8Array(file).buffer)
        const across = model?.body.positions.filter((_, index) => index % 3 === 0) ?? new Float32Array()

        expect(across.reduce((lowest, place) => Math.min(lowest, place), 0)).toBeLessThan(-0.5)
        expect(across.reduce((highest, place) => Math.max(highest, place), 0)).toBeGreaterThan(1)
    })
})
