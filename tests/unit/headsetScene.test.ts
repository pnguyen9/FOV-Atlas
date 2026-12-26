import { describe, expect, it, vi } from 'vitest'
import { angleBetween, normalized, straightAhead, upward, type Vector3 } from '../../src/lib/headFrame'
import { colourOf, createHeadsetScenes, panoramaSurface, type SceneFiles } from '../../src/lib/headsetScene'
import type { Mesh } from '../../src/lib/measureScene'
import { modelBytes } from './modelFixture'
import { sceneNames } from '../../src/lib/scene'

const pointAt = (values: Float32Array, corner: number): Vector3 => ({
    right: values.at(corner * 3) ?? Number.NaN,
    up: values.at(corner * 3 + 1) ?? Number.NaN,
    back: values.at(corner * 3 + 2) ?? Number.NaN,
})
const pointsOf = (mesh: Mesh): Vector3[] => Array.from({ length: mesh.count }, (_, corner) => pointAt(mesh.positions, corner))
const filesWith = (parts: Partial<SceneFiles> = {}): SceneFiles => ({ picture: () => Promise.resolve(null), file: () => Promise.resolve(null), ...parts })
const noFiles = filesWith()
/** Long enough for every load of a stand-in to have settled. */
const loaded = (): Promise<unknown> => new Promise((resolve) => {
    setTimeout(resolve, 0)
})
const photo = {} as TexImageSource

describe('colourOf', () => {
    it('reads each channel as a share of full brightness', () => {
        expect(colourOf('#ff0033')).toEqual([1, 0, 0.2])
    })
})

describe('createHeadsetScenes', () => {
    it.each(sceneNames)('draws %s all around the viewer, every corner a real place', (name) => {
        const { sky, solid } = createHeadsetScenes(noFiles)(name)
        const places = [...pointsOf(sky), ...(solid === null ? [] : pointsOf(solid))]

        expect(places.length % 3).toBe(0)
        expect(places.every((place) => Number.isFinite(place.right + place.up + place.back))).toBe(true)

        for (const direction of [straightAhead, upward, { right: 0, up: 0, back: 1 }, { right: 0, up: -1, back: 0 }]) {
            expect(pointsOf(sky).some((place) => angleBetween(place, direction) < 0.1)).toBe(true)
        }
    })

    it.each(['void', 'room'] as const)('puts %s both ahead of the viewer and behind', (name) => {
        const solid = createHeadsetScenes(noFiles)(name).solid

        if (solid === null) throw new Error('no sketch')
        const depths = pointsOf(solid).map((place) => -place.back)

        expect(Math.min(...depths)).toBeLessThan(-2)
        expect(Math.max(...depths)).toBeGreaterThan(3)
    })

    it('leads no shape in front of the viewer to a corner level with them', () => {
        const solid = createHeadsetScenes(noFiles)('room').solid

        if (solid === null) throw new Error('no sketch')
        const places = pointsOf(solid)
        const triangles = Array.from({ length: places.length / 3 }, (_, index) => places.slice(index * 3, index * 3 + 3))
        const reachingAhead = triangles.filter((corners) => corners.some((corner) => corner.back < -1))

        expect(reachingAhead.length).toBeGreaterThan(0)
        expect(reachingAhead.flat().every((corner) => Math.abs(corner.back) > 0.1)).toBe(true)
    })

    it('draws the grid’s lines equally wide to the eye, near and far', () => {
        const solid = createHeadsetScenes(noFiles)('void').solid

        if (solid === null) throw new Error('no sketch')
        const floorOnly = (corner: number): boolean => corner % 3 === 0 && pointAt(solid.colours, corner).back > 0.5
        const widths = Array.from({ length: solid.count }, (_, corner) => corner)
            .filter(floorOnly)
            .map((corner) => angleBetween(normalized(pointAt(solid.positions, corner)), normalized(pointAt(solid.positions, corner + 1))))
            .filter((width) => width < 1)

        expect(widths.length).toBeGreaterThan(100)
        expect(Math.max(...widths)).toBeLessThan(0.2)
    })

    it('makes each scene once', () => {
        const sceneNamed = createHeadsetScenes(noFiles)

        expect(sceneNamed('room')).toBe(sceneNamed('room'))
    })

    it('loads each file once, from the first scene shown, and gives each to its own scene alone', async () => {
        const picture = vi.fn<SceneFiles['picture']>(() => Promise.resolve(photo))
        const file = vi.fn<SceneFiles['file']>(() => Promise.resolve(modelBytes()))
        const sceneNamed = createHeadsetScenes(filesWith({ picture, file }))

        expect(sceneNamed('void').panorama()).toBeNull()
        expect(sceneNamed('cockpit').panorama()).toBeNull()
        expect(sceneNamed('car').model()).toBeNull()
        expect(file).not.toHaveBeenCalled()
        await loaded()
        expect(picture.mock.calls).toEqual([['scenes/cockpit-360.webp'], ['scenes/car-details.webp']])
        expect(file.mock.calls).toEqual([['scenes/car.bin']])
        expect(sceneNamed('cockpit').panorama()?.picture).toBe(photo)
        expect(sceneNamed('cockpit').panorama()).toBe(sceneNamed('cockpit').panorama())
        expect(sceneNamed('cockpit').model()).toBeNull()
        expect(sceneNamed('car').model()?.details.picture).toBe(photo)
        expect(sceneNamed('car').model()).toBe(sceneNamed('car').model())
        expect(sceneNamed('car').panorama()).toBeNull()
        expect(sceneNamed('void').panorama()).toBeNull()
        expect(sceneNamed('void').model()).toBeNull()
    })

    const failing = () => Promise.reject(new Error('offline'))

    it.each<[string, SceneFiles['picture']]>([
        ['cannot be had', () => Promise.resolve(null)],
        ['fails to load', failing],
    ])('keeps the plain sky when the photo %s, and still loads the model', async (_, picture) => {
        const sceneNamed = createHeadsetScenes({
            picture: (path) => (path.includes('cockpit') ? picture(path) : Promise.resolve(photo)),
            file: () => Promise.resolve(modelBytes()),
        })

        sceneNamed('cockpit')
        await loaded()
        expect(sceneNamed('cockpit').panorama()).toBeNull()
        expect(sceneNamed('cockpit').sky.count).toBeGreaterThan(0)
        expect(sceneNamed('car').model()).not.toBeNull()
    })

    it.each<[string, Partial<SceneFiles>]>([
        ['its model cannot be had', { picture: () => Promise.resolve(photo) }],
        ['its model fails to load', { picture: () => Promise.resolve(photo), file: failing }],
        ['its model is not valid', { picture: () => Promise.resolve(photo), file: () => Promise.resolve(new ArrayBuffer(8)) }],
        ['its picture cannot be had', { file: () => Promise.resolve(modelBytes()) }],
    ])('keeps the plain sky around the car when %s', async (_, parts) => {
        const car = createHeadsetScenes(filesWith(parts))('car')

        await loaded()
        expect(car.model()).toBeNull()
        expect(car.sky.count).toBeGreaterThan(0)
    })
})

describe('panoramaSurface', () => {
    it('puts the photo’s middle straight ahead, its left on the left and its top up', () => {
        const { corners, spots } = panoramaSurface(photo)
        const spotToward = (direction: Vector3): number[] => {
            const corner = Array.from({ length: corners.length / 3 }, (_, index) => index)
                .find((index) => angleBetween(normalized(pointAt(corners, index)), direction) < 0.1) ?? -1

            return [spots.at(corner * 2) ?? Number.NaN, spots.at(corner * 2 + 1) ?? Number.NaN]
        }

        expect(spots.length / 2).toBe(corners.length / 3)
        expect(spotToward(straightAhead)[0]).toBeCloseTo(0.5, 5)
        expect(spotToward(straightAhead)[1]).toBeCloseTo(0.5, 5)
        expect(spotToward({ right: -1, up: 0, back: 0 })[0]).toBeCloseTo(0.25, 5)
        expect(spotToward(upward)[1]).toBe(0)
    })
})
