/**
 * What the measure shows, as coloured triangles of directions: the still line, the dot to look
 * at, the targets with their rings, and where each controller's ray points. Only the eye being
 * measured sees the line; both eyes see the rest.
 *
 * The dot and the line move with the head (head frame), so turning the head toward a target
 * changes nothing about what is being judged. The targets stay where they are in the room (room
 * frame), and the pointer is built once around straight ahead and drawn in each controller ray's
 * own frame (ray frame); the renderer turns each frame into the view with its own matrix, so
 * nothing is rebuilt when the head or a controller moves. Each part is rebuilt only when what it
 * shows changes.
 *
 * The scene is drawn far enough away that a controller's ray, wherever the hand holds it, meets
 * the targets within a degree or two of where its direction alone points. So a ray is shown as a
 * pointer in its direction, and the same direction decides which target it selects.
 *
 * The line is a short straight line across its direction: a stretch of the great circle through
 * the probed point, perpendicular to the way from straight ahead to it. Being straight, it lies
 * flat along a straight picture edge it meets. Its centre sits at the probed angle from straight
 * ahead, which is the angle stored; its ends lie slightly further out.
 *
 * Everything has a black border or backing, so it stands out over the brightest scene and looks
 * the same as without one on black. The line's border is thinnest toward the dot: over a scene,
 * that side of it comes into view before the line does, and must not pass for it.
 */

import type { AnswerTarget, TargetAction } from './answerTargets.ts'
import { degreesOf, radians } from './degrees.ts'
import { added, cross, dot, headDirection, lengthOf, normalized, scaled, straightAhead, upward, type Vector3 } from './headFrame.ts'
import type { Highlight } from './measureFlow.ts'
import type { Probe } from './measureSession.ts'
import { directions, turnOf } from './submission.ts'

export const sceneLook = {
    /** The line covers this many degrees of turn on each side of its direction, its direction's own share. */
    lineHalfTurn: 180 / directions.length,
    /** Close to straight ahead that share is short, so the line never gets shorter than twice this, in degrees. */
    minimumLineHalfLength: 10,
    /** Across the line, in degrees: wide enough to catch the eye at the edge of what it sees. */
    lineThickness: 0.6,
    dotRadius: 0.25,
    /** Where a controller's ray points: a dot inside a ring, in degrees. */
    pointerDotRadius: 0.35,
    pointerRingRadius: 1,
    pointerRingThickness: 0.25,
    /** The black border around the line, and around the dot, the pointer and the targets, in degrees. */
    lineBorder: 0.6,
    /** The line's border on the side facing the dot: well under the half degree an edge is found to. */
    lineInnerBorder: 0.15,
    border: 0.25,
    /** Around each target, its ring sits at the target's own radius. */
    ringThickness: 0.6,
    /** The symbol's size inside a ring, as a share of the ring's radius. */
    symbolShare: 0.42,
    symbolThickness: 0.5,
    /** A faint target's backing reaches this share of its radius, just around the symbol. */
    faintShare: 0.55,
    /** Where a message sits: its centre this many degrees above the dot, this many degrees wide. */
    messageAbove: 14,
    messageWidth: 44,
} as const

export type Colour = readonly [number, number, number]
const colours = {
    border: [0, 0, 0],
    line: [1, 1, 1],
    dot: [0.85, 0.85, 0.85],
    ring: [0.3, 0.3, 0.3],
    fill: [0.43, 0.61, 1],
    yes: [0.35, 0.85, 0.45],
    no: [0.95, 0.4, 0.4],
    back: [0.85, 0.85, 0.85],
    start: [0.43, 0.61, 1],
    'head-pointing': [0.43, 0.61, 1],
    background: [0.85, 0.85, 0.85],
    still: [0.85, 0.85, 0.85],
    bare: [0.85, 0.85, 0.85],
    faint: [0.45, 0.45, 0.45],
    pointer: [1, 0.85, 0.3],
} as const satisfies Record<string, Colour>

/**
 * A list of triangle corners, three numbers of position and three of colour each, kept in typed
 * arrays that are reused and only grow. `version` changes whenever the corners do.
 */
export class Mesh {
    positions = new Float32Array(3 * 256)
    colours = new Float32Array(3 * 256)
    count = 0
    version = 0

    begin(): void {
        this.count = 0
    }

    corner(position: Vector3, colour: Colour): void {
        if ((this.count + 1) * 3 > this.positions.length) this.grow()
        const offset = this.count * 3

        this.positions.set([position.right, position.up, position.back], offset)
        this.colours.set(colour, offset)
        this.count += 1
    }

    end(): void {
        this.version += 1
    }

    private grow(): void {
        const [positions, colours] = [new Float32Array(this.positions.length * 2), new Float32Array(this.colours.length * 2)]

        positions.set(this.positions)
        colours.set(this.colours)
        this.positions = positions
        this.colours = colours
    }
}

/** Two perpendicular unit directions across `centre`: its own up, and its own left. */
interface Basis {
    readonly centre: Vector3
    readonly up: Vector3
    readonly left: Vector3
}

const headBasis: Basis = { centre: straightAhead, up: upward, left: { right: -1, up: 0, back: 0 } }

/**
 * A basis around `centre` whose up leans toward `leaningUp`; with `centre` along it, straight
 * ahead takes its place, and with `centre` along both, any direction across it does.
 */
export function basisAround(centre: Vector3, leaningUp: Vector3): Basis {
    const across = (toward: Vector3): Vector3 => added(toward, scaled(centre, -dot(toward, centre)))
    const leaning = [across(leaningUp), across(straightAhead)].find((candidate) => lengthOf(candidate) > 1e-6)
    const up = normalized(leaning ?? { right: 1, up: 0, back: 0 })

    return { centre, up, left: cross(up, centre) }
}

/** The direction `away` degrees from the basis centre, turned `turn` degrees from its up toward its left. */
function aroundPoint(basis: Basis, away: number, turn: number): Vector3 {
    const [awayRadians, turnRadians] = [radians(away), radians(turn)]

    return added(
        scaled(basis.centre, Math.cos(awayRadians)),
        scaled(basis.up, Math.cos(turnRadians) * Math.sin(awayRadians)),
        scaled(basis.left, Math.sin(turnRadians) * Math.sin(awayRadians)),
    )
}

/** The point on the plane touching the basis centre, given in degrees right and up of it. */
function onPlane(basis: Basis, right: number, up: number): Vector3 {
    return normalized(added(basis.centre, scaled(basis.left, -Math.tan(radians(right))), scaled(basis.up, Math.tan(radians(up)))))
}

function quad(mesh: Mesh, first: Vector3, second: Vector3, third: Vector3, fourth: Vector3, colour: Colour): void {
    mesh.corner(first, colour)
    mesh.corner(second, colour)
    mesh.corner(third, colour)
    mesh.corner(first, colour)
    mesh.corner(third, colour)
    mesh.corner(fourth, colour)
}

/** The part of the ring between two distances from the basis centre, from one turn to another. */
function band(mesh: Mesh, basis: Basis, inner: number, outer: number, fromTurn: number, toTurn: number, colour: Colour): void {
    const pieces = Math.max(1, Math.ceil(Math.abs(toTurn - fromTurn) / 5))

    for (let piece = 0; piece < pieces; piece += 1) {
        const start = fromTurn + ((toTurn - fromTurn) * piece) / pieces
        const end = fromTurn + ((toTurn - fromTurn) * (piece + 1)) / pieces

        quad(mesh, aroundPoint(basis, inner, start), aroundPoint(basis, outer, start), aroundPoint(basis, outer, end), aroundPoint(basis, inner, end), colour)
    }
}

type PlanePoint = readonly [number, number]

/** A straight stroke on the plane touching the basis centre, between two points given in degrees right and up of it. */
function stroke(mesh: Mesh, basis: Basis, from: PlanePoint, to: PlanePoint, colour: Colour): void {
    const [deltaRight, deltaUp] = [to[0] - from[0], to[1] - from[1]]
    const length = Math.hypot(deltaRight, deltaUp)
    const half = sceneLook.symbolThickness / 2
    const [acrossRight, acrossUp] = [(-deltaUp / length) * half, (deltaRight / length) * half]

    quad(
        mesh,
        onPlane(basis, from[0] + acrossRight, from[1] + acrossUp),
        onPlane(basis, from[0] - acrossRight, from[1] - acrossUp),
        onPlane(basis, to[0] - acrossRight, to[1] - acrossUp),
        onPlane(basis, to[0] + acrossRight, to[1] + acrossUp),
        colour,
    )
}

/** Half the line's length, in degrees along it, at `angle` degrees from straight ahead. */
export function lineHalfLength(angle: number): number {
    // On the sphere, a stretch of great circle reaching `lineHalfTurn` of turn either side of a point
    // `angle` degrees out has tan(half length) = tan(half turn) · sin(angle).
    const shareHalf = degreesOf(Math.atan(Math.tan(radians(sceneLook.lineHalfTurn)) * Math.sin(radians(angle))))

    return Math.max(shareHalf, sceneLook.minimumLineHalfLength)
}

interface LineBorder {
    /** On the side facing straight ahead, in degrees. */
    readonly inner: number
    /** On the far side and at both ends, in degrees. */
    readonly outer: number
}

/** The line across the probed direction, larger by its border, as one quad: a great circle looks straight in every view. */
function line(mesh: Mesh, probe: Probe, border: LineBorder, colour: Colour): void {
    const turn = degreesOf(turnOf(probe.direction))
    const centre = headDirection(turn, probe.angle)
    // Along the line: the way the turn grows. Inward: across the line, toward straight ahead.
    const along = headDirection(turn + 90, 90)
    const inward = cross(along, centre)
    const halfLength = radians(lineHalfLength(probe.angle) + border.outer)
    const reach = (width: number): number => Math.tan(radians(sceneLook.lineThickness / 2 + width))
    const [near, far] = [reach(border.inner), -reach(border.outer)]
    const end = (side: number, across: number): Vector3 =>
        normalized(added(scaled(centre, Math.cos(halfLength)), scaled(along, side * Math.sin(halfLength)), scaled(inward, across)))

    quad(mesh, end(-1, far), end(-1, near), end(1, near), end(1, far), colour)
}

type Strokes = readonly (readonly [PlanePoint, PlanePoint])[]

const frameStrokes: Strokes = [
    [
        [-1, 0.8],
        [1, 0.8],
    ],
    [
        [1, 0.8],
        [1, -0.8],
    ],
    [
        [1, -0.8],
        [-1, -0.8],
    ],
    [
        [-1, -0.8],
        [-1, 0.8],
    ],
]

const symbolStrokes: Readonly<Record<TargetAction, Strokes>> = {
    yes: [
        [
            [-1, 0],
            [-0.3, -0.8],
        ],
        [
            [-0.3, -0.8],
            [1, 0.9],
        ],
    ],
    no: [
        [
            [-0.8, -0.8],
            [0.8, 0.8],
        ],
        [
            [-0.8, 0.8],
            [0.8, -0.8],
        ],
    ],
    // An arrow pointing left: back one answer.
    back: [
        [
            [1, 0],
            [-0.9, 0],
        ],
        [
            [-0.2, 0.7],
            [-0.9, 0],
        ],
        [
            [-0.2, -0.7],
            [-0.9, 0],
        ],
    ],
    // A triangle pointing right, as on a play button: start.
    start: [
        [
            [-0.6, 0.9],
            [-0.6, -0.9],
        ],
        [
            [-0.6, 0.9],
            [0.9, 0],
        ],
        [
            [-0.6, -0.9],
            [0.9, 0],
        ],
    ],
    // A downward arrow toward the chin: point with the head.
    'head-pointing': [
        [
            [0, 1],
            [0, -0.9],
        ],
        [
            [-0.7, -0.2],
            [0, -0.9],
        ],
        [
            [0.7, -0.2],
            [0, -0.9],
        ],
    ],
    // A framed picture of a mountain: show another background.
    background: [
        ...frameStrokes,
        [
            [-0.7, -0.6],
            [0, 0.35],
        ],
        [
            [0, 0.35],
            [0.7, -0.6],
        ],
    ],
    // An empty box: tick it to keep the scene still.
    still: frameStrokes,
    // An eye: only the scene to look at.
    bare: [
        [
            [-1, 0],
            [-0.4, 0.6],
        ],
        [
            [-0.4, 0.6],
            [0.4, 0.6],
        ],
        [
            [0.4, 0.6],
            [1, 0],
        ],
        [
            [1, 0],
            [0.4, -0.6],
        ],
        [
            [0.4, -0.6],
            [-0.4, -0.6],
        ],
        [
            [-0.4, -0.6],
            [-1, 0],
        ],
        [
            [0, 0.15],
            [0, -0.15],
        ],
    ],
}
const tickStrokes: Strokes = [
    [
        [-0.55, 0.05],
        [-0.15, -0.4],
    ],
    [
        [-0.15, -0.4],
        [0.6, 0.45],
    ],
]
const strokesOf = (target: AnswerTarget): Strokes =>
    target.ticked === true ? [...symbolStrokes[target.action], ...tickStrokes] : symbolStrokes[target.action]

const ringBands = (inner: number, outer: number) => ({ inner, outer })
const targetRing = (target: AnswerTarget) => ringBands(target.radius - sceneLook.ringThickness, target.radius)
const pointerRing = ringBands(sceneLook.pointerRingRadius - sceneLook.pointerRingThickness, sceneLook.pointerRingRadius)

/** Fills are redrawn in steps this fine, so a ring held still is not rebuilt every frame. */
const fillSteps = 100
const fillStep = (fill: number): number => Math.round(Math.min(1, Math.max(0, fill)) * fillSteps)

/** Where each corner of `messageCorners` takes the message from: bottom left, bottom right, top right, and so on. */
export const messageSpots = new Float32Array([0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0])

/** Corners of the message's rectangle, two triangles, head frame, for a picture `aspect` times wider than high. */
export function messageCorners(aspect: number): Float32Array {
    const halfWidth = sceneLook.messageWidth / 2
    const halfHeight = halfWidth / aspect
    const centreUp = sceneLook.messageAbove
    const points: PlanePoint[] = [
        [-halfWidth, centreUp - halfHeight],
        [halfWidth, centreUp - halfHeight],
        [halfWidth, centreUp + halfHeight],
        [-halfWidth, centreUp - halfHeight],
        [halfWidth, centreUp + halfHeight],
        [-halfWidth, centreUp + halfHeight],
    ]
    const corners = new Float32Array(points.length * 3)

    points.forEach(([right, up], cornerIndex) => {
        const point = onPlane(headBasis, right, up)

        corners.set([point.right, point.up, point.back], cornerIndex * 3)
    })
    return corners
}

/** The scene's parts, each rebuilt only when what it shows changes. */
export class MeasureScene {
    /** The line, in the head frame, for the eye being measured only; empty without a probe. */
    readonly line = new Mesh()
    /** The dot, in the head frame. */
    readonly dot = new Mesh()
    /** The targets, in the room frame. */
    readonly room = new Mesh()
    /** The filled part of a target's ring, in the room frame. */
    readonly fill = new Mesh()
    /** Where a controller's ray points, in the ray frame: drawn once per controller, each with its ray's own matrix. */
    readonly pointer = new Mesh()

    private shownProbe: Probe | null | undefined = undefined
    private shownFill: string | undefined = undefined
    private targets: readonly AnswerTarget[] = []

    constructor() {
        band(this.dot, headBasis, 0, sceneLook.dotRadius + sceneLook.border, 0, 360, colours.border)
        band(this.dot, headBasis, 0, sceneLook.dotRadius, 0, 360, colours.dot)
        this.dot.end()
        band(this.pointer, headBasis, 0, sceneLook.pointerDotRadius + sceneLook.border, 0, 360, colours.border)
        band(this.pointer, headBasis, pointerRing.inner - sceneLook.border, pointerRing.outer + sceneLook.border, 0, 360, colours.border)
        band(this.pointer, headBasis, 0, sceneLook.pointerDotRadius, 0, 360, colours.pointer)
        band(this.pointer, headBasis, pointerRing.inner, pointerRing.outer, 0, 360, colours.pointer)
        this.pointer.end()
    }

    /** Shows the line at the probe, or none. */
    showProbe(probe: Probe | null): void {
        const shown = this.shownProbe

        const unchanged = shown !== undefined
            && (shown === probe || (shown !== null && probe !== null && shown.direction === probe.direction && shown.angle === probe.angle))

        if (unchanged) return
        this.shownProbe = probe
        this.line.begin()

        if (probe !== null) {
            line(this.line, probe, { inner: sceneLook.lineInnerBorder, outer: sceneLook.lineBorder }, colours.border)
            line(this.line, probe, { inner: 0, outer: 0 }, colours.line)
        }
        this.line.end()
    }

    /** Hangs the targets in the room, replacing any before. */
    placeTargets(targets: readonly AnswerTarget[]): void {
        this.targets = targets
        this.room.begin()

        for (const target of targets) {
            const basis = basisAround(target.direction, upward)
            const ring = targetRing(target)

            const faint = target.faint === true

            band(this.room, basis, 0, faint ? target.radius * sceneLook.faintShare : ring.outer + sceneLook.border, 0, 360, colours.border)

            if (!faint) band(this.room, basis, ring.inner, ring.outer, 0, 360, colours.ring)

            for (const [from, to] of strokesOf(target)) {
                const size = sceneLook.symbolShare * target.radius

                stroke(this.room, basis, [from[0] * size, from[1] * size], [to[0] * size, to[1] * size], faint ? colours.faint : colours[target.action])
            }
        }
        this.room.end()
        this.shownFill = undefined
        this.showHighlight(null)
    }

    /** Fills the ring of the highlighted target as far as given. */
    showHighlight(highlight: Highlight | null): void {
        const target = highlight === null ? undefined : this.targets.find((candidate) => candidate.action === highlight.action)
        const step = highlight === null || target === undefined ? 0 : fillStep(highlight.fill)
        const key = target === undefined || step === 0 ? 'empty' : `${target.action}:${String(step)}`

        if (key === this.shownFill) return
        this.shownFill = key
        this.fill.begin()

        if (target !== undefined && step > 0) {
            const ring = targetRing(target)

            band(this.fill, basisAround(target.direction, upward), ring.inner, ring.outer, 0, (-360 * step) / fillSteps, colours.fill)
        }
        this.fill.end()
    }
}
