/**
 * Reads a 3D scene written by `scripts/prepare-car-scene.py`. A file is refused whole, never
 * repaired, when its mark, length, counts, lengths in metres or corner numbers are not what the
 * script writes.
 *
 * Every number is little-endian, and a position is three whole numbers from -32767 to 32767, the
 * largest standing for the part's reach in metres, along the axes of `headFrame.ts` with the
 * viewer's eyes in the middle. After the mark come, one after another:
 *  - the surroundings, then the body, each a corner count, a triangle count and a reach, the
 *    corners' positions, their colours (three bytes each) and three corner numbers per triangle;
 *  - the pictured triangles: their count and reach, their corners' positions, then where each
 *    corner takes the picture from, across and down it, 65535 being its far edge.
 */

/** Triangles sharing corners, each corner with its own colour. */
export interface ColouredModel {
    /** Three numbers per corner, in metres. */
    readonly positions: Float32Array
    /** Three shares of full brightness per corner. */
    readonly colours: Float32Array
    /** Three corner numbers per triangle. */
    readonly triangles: Uint16Array
}

/** Triangles to lay a picture on, corner by corner. */
export interface PicturedModel {
    readonly corners: Float32Array
    /** Where each corner takes the picture from: across and down it, 0 to 1. */
    readonly spots: Float32Array
}

export interface SceneModel {
    /** What lies around the body, back to front, so later triangles paint over earlier ones. */
    readonly surroundings: ColouredModel
    /** What the viewer sits in, in no order: nearer parts hide farther ones. */
    readonly body: ColouredModel
    readonly pictured: PicturedModel
}

/** "FAM1" */
const mark = 0x314d4146
const markBytes = 4
const colouredHeadBytes = 12
const picturedHeadBytes = 8
const largestPosition = 32767
const largestSpot = 65535
const largestColour = 255

/** Above what the script writes. A corner number has 16 bits, so more corners than that could not be told apart. */
export const modelLimits = { corners: 65536, triangles: 200_000, picturedTriangles: 10_000, reach: 2000 } as const

/** A part and where the next one starts. */
interface Read<Part> {
    readonly part: Part
    readonly end: number
}

const isCountUpTo = (count: number, limit: number): boolean => count > 0 && count <= limit
const isReach = (reach: number): boolean => reach > 0 && reach <= modelLimits.reach

/** `count` positions in metres, or null when a number lies outside the range. */
function positionsAt(view: DataView, start: number, count: number, reach: number): Float32Array | null {
    const positions = new Float32Array(count * 3).map((_, index) => (view.getInt16(start + index * 2, true) / largestPosition) * reach)

    return positions.some((position) => position < -reach) ? null : positions
}

function colouredPart(view: DataView, start: number): Read<ColouredModel> | null {
    if (start + colouredHeadBytes > view.byteLength) return null
    const cornerCount = view.getUint32(start, true)
    const triangleCount = view.getUint32(start + 4, true)
    const reach = view.getFloat32(start + 8, true)

    if (!isCountUpTo(cornerCount, modelLimits.corners) || !isCountUpTo(triangleCount, modelLimits.triangles) || !isReach(reach)) return null
    const colourStart = start + colouredHeadBytes + cornerCount * 6
    const triangleStart = colourStart + cornerCount * 3
    const end = triangleStart + triangleCount * 6

    if (end > view.byteLength) return null
    const positions = positionsAt(view, start + colouredHeadBytes, cornerCount, reach)

    if (positions === null) return null
    const triangles = new Uint16Array(triangleCount * 3).map((_, index) => view.getUint16(triangleStart + index * 2, true))

    if (triangles.some((corner) => corner >= cornerCount)) return null
    const colours = new Float32Array(cornerCount * 3).map((_, index) => view.getUint8(colourStart + index) / largestColour)

    return { part: { positions, colours, triangles }, end }
}

function picturedPart(view: DataView, start: number): Read<PicturedModel> | null {
    if (start + picturedHeadBytes > view.byteLength) return null
    const triangleCount = view.getUint32(start, true)
    const reach = view.getFloat32(start + 4, true)

    if (!isCountUpTo(triangleCount, modelLimits.picturedTriangles) || !isReach(reach)) return null
    const cornerCount = triangleCount * 3
    const spotStart = start + picturedHeadBytes + cornerCount * 6
    const end = spotStart + cornerCount * 4

    if (end > view.byteLength) return null
    const corners = positionsAt(view, start + picturedHeadBytes, cornerCount, reach)

    if (corners === null) return null
    const spots = new Float32Array(cornerCount * 2).map((_, index) => view.getUint16(spotStart + index * 2, true) / largestSpot)

    return { part: { corners, spots }, end }
}

/** The scene in the file, or null when the file is not a whole and valid one. */
export function parseModel(file: ArrayBuffer): SceneModel | null {
    const view = new DataView(file)

    if (view.byteLength < markBytes || view.getUint32(0, true) !== mark) return null
    const surroundings = colouredPart(view, markBytes)

    if (surroundings === null) return null
    const body = colouredPart(view, surroundings.end)

    if (body === null) return null
    const pictured = picturedPart(view, body.end)

    if (pictured?.end !== view.byteLength) return null
    return { surroundings: surroundings.part, body: body.part, pictured: pictured.part }
}
