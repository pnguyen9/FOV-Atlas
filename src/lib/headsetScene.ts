/**
 * The "what you see" scenes as the headset draws them: a sketch as coloured triangles in metres
 * around the viewer, seen from each eye's own place, a 3D model as read from its file, and a 360°
 * photo laid on a sphere so far away that only turning the head changes the view.
 *
 * A sketch's shapes keep their order, back to front, which holds while the head stays near the
 * point the scene is placed around.
 */

import { radians } from './degrees.ts'
import { added, cross, dot, lengthOf, normalized, scaled, yawPitchDirection, type Vector3 } from './headFrame.ts'
import { Mesh, type Colour } from './measureScene.ts'
import { parseModel, type SceneModel } from './modelFile.ts'
import { sceneNames, sceneOf, type Item, type ModelScene, type PhotoScene, type Point3, type Scene, type SceneName, type SketchScene } from './scene.ts'
import type { PictureSurface } from './sceneRenderer.ts'

/** How wide a stroke of one unit looks, in degrees, seen from the scene's middle. */
const strokeDegrees = 0.12
/** A stroke is cut into pieces covering at most this many degrees, so its width follows its distance. */
const strokeStep = 10
/**
 * How far behind the viewer the shapes ahead reach, and where the ones behind take over, in metres.
 * A corner level with the eye has no place on the screen, and graphics cards smear its shape's colour.
 */
const joint = { ahead: -0.5, behind: -0.4 } as const
/** Steps of the sky and the photo's sphere, in degrees: a fraction of a pixel off the true curve. */
const sphereStep = 5
const horizonColumns = 360 / sphereStep
const heightRows = 180 / sphereStep

/** A `#rrggbb` colour as three shares of full brightness. */
export function colourOf(hex: string): Colour {
    const channel = (start: number): number => Number.parseInt(hex.slice(start, start + 2), 16) / 255

    return [channel(1), channel(3), channel(5)]
}

/** The colour `share` of the way from one to another. */
function mixed([red, green, blue]: Colour, [towardRed, towardGreen, towardBlue]: Colour, share: number): Colour {
    const between = (from: number, toward: number): number => from + (toward - from) * share

    return [between(red, towardRed), between(green, towardGreen), between(blue, towardBlue)]
}

const placeOf = ([across, height, depth]: Point3): Vector3 => ({ right: across, up: height, back: -depth })

/** The points' places, those level with the viewer moved to `jointDepth` when the shape leads away from there. */
function placesOf(points: readonly Point3[], jointDepth: number): Vector3[] {
    const leadsAway = points.some(([, , depth]) => depth !== 0)

    return points.map(([across, height, depth]) => placeOf([across, height, leadsAway && depth === 0 ? jointDepth : depth]))
}

/** The flat shape between its corners, which must bulge outward everywhere. */
function fill(mesh: Mesh, corners: readonly Vector3[], colour: Colour): void {
    const [first, ...others] = corners

    others.slice(1).forEach((corner, cornerIndex) => {
        const previous = others.at(cornerIndex)

        if (first === undefined || previous === undefined) return
        mesh.corner(first, colour)
        mesh.corner(previous, colour)
        mesh.corner(corner, colour)
    })
}

/** Points along a straight line from one place to another, a few degrees apart as seen from the scene's middle. */
function pointsAlong(start: Vector3, end: Vector3): Vector3[] {
    const along = normalized(added(end, scaled(start, -1)))
    const nearest = added(start, scaled(along, -dot(start, along)))
    const away = lengthOf(nearest)
    const [from, to] = [Math.atan2(dot(start, along), away), Math.atan2(dot(end, along), away)]
    const pieces = Math.max(1, Math.ceil((to - from) / radians(strokeStep)))

    return Array.from({ length: pieces + 1 }, (_, index) =>
        added(nearest, scaled(along, away * Math.tan(from + ((to - from) * index) / pieces))))
}

/** A line facing the scene's middle, looking equally wide from there all along. */
function strokeBetween(mesh: Mesh, start: Vector3, end: Vector3, width: number, colour: Colour): void {
    const across = normalized(cross(added(end, scaled(start, -1)), start))
    const points = pointsAlong(start, end)
    const half = Math.tan(radians((width * strokeDegrees) / 2))
    const beside = (place: Vector3, side: number): Vector3 => added(place, scaled(across, side * half * lengthOf(place)))

    points.slice(1).forEach((next, pointIndex) => {
        const point = points.at(pointIndex) ?? start

        fill(mesh, [beside(point, -1), beside(point, 1), beside(next, 1), beside(next, -1)], colour)
    })
}

function addItem(mesh: Mesh, item: Item, ground: Colour, jointDepth: number): void {
    if (item.kind === 'segment') {
        const colour = mixed(ground, colourOf(item.stroke), item.strokeOpacity)
        const [start, end] = placesOf([item.start, item.end], jointDepth)

        if (start !== undefined && end !== undefined) strokeBetween(mesh, start, end, item.strokeWidth, colour)
        return
    }
    const corners = placesOf(item.points, jointDepth)

    fill(mesh, corners, colourOf(item.fill))

    if (item.outline === undefined) return
    const { stroke, strokeWidth } = item.outline
    const colour = colourOf(stroke)

    corners.forEach((corner, cornerIndex) => {
        strokeBetween(mesh, corner, corners.at((cornerIndex + 1) % corners.length) ?? corner, strokeWidth, colour)
    })
}

function solidMesh(scene: SketchScene): Mesh {
    const mesh = new Mesh()
    const ground = colourOf(scene.ground)

    mesh.begin()

    for (const item of scene.behind()) addItem(mesh, item, ground, joint.behind)

    for (const item of scene.items()) addItem(mesh, item, ground, joint.ahead)
    mesh.end()
    return mesh
}

interface SpherePoint {
    readonly direction: Vector3
    /** From the left edge of a 360° photo to its right one, 0 to 1; straight ahead is its middle. */
    readonly across: number
    /** From straight up to straight down, 0 to 1. */
    readonly down: number
}

/** Every triangle of a sphere of directions, corner by corner, each with its place on a 360° photo. */
function spherePoints(): SpherePoint[] {
    const pointAt = (column: number, row: number): SpherePoint => {
        const across = column / horizonColumns
        const down = row / heightRows

        return { direction: yawPitchDirection(180 - across * 360, 90 - down * 180), across, down }
    }

    return Array.from({ length: heightRows * horizonColumns }).flatMap((_, pieceIndex) => {
        const column = pieceIndex % horizonColumns
        const row = Math.floor(pieceIndex / horizonColumns)
        const [topLeft, topRight] = [pointAt(column, row), pointAt(column + 1, row)]
        const [bottomLeft, bottomRight] = [pointAt(column, row + 1), pointAt(column + 1, row + 1)]

        return [topLeft, bottomLeft, bottomRight, topLeft, bottomRight, topRight]
    })
}

/** The sky's shades from straight up to the horizon, and the ground's one colour below it. */
function skyMesh({ sky, ground }: Pick<SketchScene, 'sky' | 'ground'>, points: readonly SpherePoint[]): Mesh {
    const mesh = new Mesh()
    const [top, bottom, below] = [colourOf(sky[0]), colourOf(sky[1]), colourOf(ground)]

    mesh.begin()

    for (let first = 0; first < points.length; first += 3) {
        const corners = points.slice(first, first + 3)
        const underHorizon = corners.some((corner) => corner.down > 0.5)

        for (const { direction, down } of corners) mesh.corner(direction, underHorizon ? below : mixed(top, bottom, down * 2))
    }
    mesh.end()
    return mesh
}

/** A 360° photo on a sphere of directions, its middle straight ahead. */
export function panoramaSurface(picture: TexImageSource, points: readonly SpherePoint[] = spherePoints()): PictureSurface {
    return {
        picture,
        corners: new Float32Array(points.flatMap(({ direction }) => [direction.right, direction.up, direction.back])),
        spots: new Float32Array(points.flatMap(({ across, down }) => [across, down])),
    }
}

/** A 3D model with the picture its pictured triangles show. */
export interface HeadsetModel extends Pick<SceneModel, 'surroundings' | 'body'> {
    readonly details: PictureSurface
}

/** What to draw for one scene. */
export interface HeadsetScene {
    /** Directions, drawn first; all there is of a photo or model scene until its files have loaded. */
    readonly sky: Mesh
    /** Places in metres around the scene's middle, or null for a scene that isn't a sketch. */
    readonly solid: Mesh | null
    /** Directions, or null without a photo, or before it has loaded. */
    readonly panorama: () => PictureSurface | null
    /** Places in metres around the scene's middle, or null without a model, or before it has loaded. */
    readonly model: () => HeadsetModel | null
}

/** Loads the site's files by their path under `public/`, giving null for one that can't be had. */
export interface SceneFiles {
    picture(path: string): Promise<TexImageSource | null>
    file(path: string): Promise<ArrayBuffer | null>
}

async function loadedPanorama(files: SceneFiles, scene: PhotoScene, points: readonly SpherePoint[]): Promise<PictureSurface | null> {
    const picture = await files.picture(scene.panorama)

    return picture === null ? null : panoramaSurface(picture, points)
}

/** The model with its picture, or null when either can't be had or the model isn't valid. */
async function loadedModel(files: SceneFiles, scene: ModelScene): Promise<HeadsetModel | null> {
    const [file, picture] = await Promise.all([files.file(scene.model), files.picture(scene.details)])

    if (file === null || picture === null) return null
    const model = parseModel(file)

    return model === null ? null : { surroundings: model.surroundings, body: model.body, details: { picture, ...model.pictured, shrinks: true } }
}

/**
 * Each scene's drawing, made the first time it is asked for and kept. The photo, then the 3D
 * model, start loading with the first scene shown, whichever it is, so they are usually there by
 * the time their turn comes. One follows the other, so that their work never falls in one frame.
 */
export function createHeadsetScenes(files: SceneFiles): (name: SceneName) => HeadsetScene {
    const made = new Map<SceneName, HeadsetScene>()
    const panoramas = new Map<SceneName, PictureSurface>()
    const models = new Map<SceneName, HeadsetModel>()
    let sphere: readonly SpherePoint[] | null = null
    let loading = false
    const sharedSphere = (): readonly SpherePoint[] => (sphere ??= spherePoints())
    const load = async (scene: Scene): Promise<void> => {
        if (scene.kind === 'photo') {
            const panorama = await loadedPanorama(files, scene, sharedSphere())

            if (panorama !== null) panoramas.set(scene.id, panorama)
        }

        if (scene.kind === 'model') {
            const model = await loadedModel(files, scene)

            if (model !== null) models.set(scene.id, model)
        }
    }
    const loadAll = async (): Promise<void> => {
        for (const name of sceneNames) await load(sceneOf(name)).catch(() => undefined)
    }

    return (name) => {
        if (!loading) {
            loading = true
            void loadAll()
        }
        const kept = made.get(name)

        if (kept !== undefined) return kept
        const scene = sceneOf(name)
        const drawn: HeadsetScene = {
            sky: skyMesh(scene, sharedSphere()),
            solid: scene.kind === 'sketch' ? solidMesh(scene) : null,
            panorama: () => panoramas.get(name) ?? null,
            model: () => models.get(name) ?? null,
        }

        made.set(name, drawn)
        return drawn
    }
}
