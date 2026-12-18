/**
 * One eye's picture: a flat rectangle a headset draws in front of the eye, turned outward, and its
 * border as the radar draws it. Pure geometry over the edge angles a headset reports.
 */

import { degreesOf, radians } from './degrees.ts'

/**
 * How far one eye's picture reaches, as the headset reports it to the browser while measuring
 * with FOV Atlas: angles from straight ahead of the head along each principal direction, like the
 * measures, so the turn of the eye's picture is included.
 */
export interface EdgeAngles {
    readonly left: number
    readonly right: number
    readonly up: number
    readonly down: number
}

/** A point of an outline, in the radar's terms: its turn from up toward the wearer's left, and its angle from straight ahead. */
export interface OutlinePoint {
    readonly turn: number
    readonly degrees: number
}

const pointsPerSide = 16

/**
 * An angle up or down from straight ahead of the head, turned into the same angle from the centre
 * of a picture turned outward by `turn`. Straight ahead meets the picture `turn` off its centre,
 * further from the eye, so the same edge sits at a smaller angle there.
 */
export const pictureVertical = (headDegrees: number, turn: number): number =>
    degreesOf(Math.atan(Math.tan(radians(headDegrees)) / Math.cos(radians(turn))))

/** The outer and inner edges of one eye's picture, measured across the picture itself. */
function sideExtents(edges: EdgeAngles, turn: number, eye: 'left' | 'right'): { readonly outer: number; readonly inner: number } {
    const [outer, inner] = eye === 'left' ? [edges.left, edges.right] : [edges.right, edges.left]

    return { outer: outer - turn, inner: inner + turn }
}

/**
 * The edges of each eye's picture across the picture itself, as VR Headset Picker gives its
 * angles: the turn taken off the outer edge and added to the inner one, heights turned back.
 */
export function pictureEdges(edges: EdgeAngles, turn: number, eye: 'left' | 'right'): EdgeAngles {
    const { outer, inner } = sideExtents(edges, turn, eye)
    const [left, right] = eye === 'left' ? [outer, inner] : [inner, outer]

    return { left, right, up: pictureVertical(edges.up, turn), down: pictureVertical(edges.down, turn) }
}

/**
 * Whether the edges, read from straight ahead of the head with the picture turned outward by
 * `turn`, can bound a flat picture: each edge less than a quarter turn from the picture's centre.
 */
export function isFlatPicture(edges: EdgeAngles, turn: number, eye: 'left' | 'right'): boolean {
    const { outer, inner } = sideExtents(edges, turn, eye)

    return [outer, inner, edges.up, edges.down].every((angle) => angle > -90 && angle < 90)
}

/**
 * The border of one eye's picture as seen from that eye. A headset draws each eye's picture flat,
 * so its border is a rectangle on a plane in front of the eye, turned outward by `turn`; the
 * radar's projection then bends its sides. The stored edges are angles from straight ahead of the
 * head along each principal direction, which this turns back into the picture's own extents.
 * Null when the edges describe no flat picture.
 */
export function pictureOutline(edges: EdgeAngles, turn: number, eye: 'left' | 'right'): OutlinePoint[] | null {
    if (!isFlatPicture(edges, turn, eye)) return null
    const turned = radians(turn)
    const picture = pictureEdges(edges, turn, eye)
    const top = Math.tan(radians(picture.up))
    const bottom = -Math.tan(radians(picture.down))
    const leftSide = -Math.tan(radians(picture.left))
    const rightSide = Math.tan(radians(picture.right))

    if (leftSide >= rightSide || bottom >= top) return null

    // The picture's own right and forward directions in the head frame, as parts to the wearer's
    // right and straight ahead; up is the same for the picture and the head.
    const outward = eye === 'left' ? -1 : 1
    const right = { sideways: Math.cos(turned), ahead: -outward * Math.sin(turned) }
    const forward = { sideways: outward * Math.sin(turned), ahead: Math.cos(turned) }
    const corners = [
        [leftSide, top],
        [leftSide, bottom],
        [rightSide, bottom],
        [rightSide, top],
    ] as const

    return corners.flatMap(([startX, startY], cornerIndex) => {
        const [endX, endY] = corners[(cornerIndex + 1) % corners.length] ?? corners[0]

        return Array.from({ length: pointsPerSide }, (_, step) => {
            const fraction = step / pointsPerSide
            const pictureX = startX + (endX - startX) * fraction
            const pictureY = startY + (endY - startY) * fraction
            const headX = pictureX * right.sideways + forward.sideways
            const headZ = pictureX * right.ahead + forward.ahead

            return {
                turn: Math.atan2(-headX, pictureY),
                degrees: degreesOf(Math.atan2(Math.hypot(headX, pictureY), headZ)),
            }
        })
    })
}
