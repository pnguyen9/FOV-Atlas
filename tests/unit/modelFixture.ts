/** A small valid 3D scene file, built from parts a test can change to break it. */

interface ColouredParts {
    readonly corners: number
    readonly triangles: number
    readonly reach: number
    readonly positions: readonly number[]
    readonly colours: readonly number[]
    readonly order: readonly number[]
}

interface PicturedParts {
    readonly triangles: number
    readonly reach: number
    readonly positions: readonly number[]
    readonly spots: readonly number[]
}

export interface ModelParts {
    readonly mark: string
    readonly surroundings: Partial<ColouredParts>
    readonly body: Partial<ColouredParts>
    readonly pictured: Partial<PicturedParts>
    /** Bytes left over at the end. */
    readonly extra: number
}

const coloured: ColouredParts = {
    corners: 3,
    triangles: 1,
    reach: 2,
    positions: [32767, 0, 0, 0, 32767, 0, 0, 0, -32767],
    colours: [255, 0, 0, 0, 255, 0, 0, 0, 255],
    order: [0, 1, 2],
}
const pictured: PicturedParts = { triangles: 1, reach: 2, positions: coloured.positions, spots: [0, 0, 65535, 0, 0, 65535] }

export function modelBytes({ mark = 'FAM1', surroundings = {}, body = {}, pictured: changed = {}, extra = 0 }: Partial<ModelParts> = {}): ArrayBuffer {
    const bytes: number[] = Array.from(mark, (letter) => letter.charCodeAt(0))
    const add = (size: number, write: (view: DataView) => void): void => {
        const view = new DataView(new ArrayBuffer(size))

        write(view)
        bytes.push(...new Uint8Array(view.buffer))
    }
    const addWhole = (value: number): void => {
        add(4, (view) => {
            view.setUint32(0, value, true)
        })
    }
    const addReach = (value: number): void => {
        add(4, (view) => {
            view.setFloat32(0, value, true)
        })
    }
    /** Two bytes hold a number below zero and its unsigned twin alike. */
    const addShorts = (values: readonly number[]): void => {
        for (const value of values) {
            add(2, (view) => {
                view.setInt16(0, value, true)
            })
        }
    }

    for (const part of [{ ...coloured, ...surroundings }, { ...coloured, ...body }]) {
        addWhole(part.corners)
        addWhole(part.triangles)
        addReach(part.reach)
        addShorts(part.positions)
        bytes.push(...part.colours)
        addShorts(part.order)
    }
    const last = { ...pictured, ...changed }

    addWhole(last.triangles)
    addReach(last.reach)
    addShorts(last.positions)
    addShorts(last.spots)
    bytes.push(...Array.from({ length: extra }, () => 0))
    return new Uint8Array(bytes).buffer
}
