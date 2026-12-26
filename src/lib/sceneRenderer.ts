/**
 * Draws the measure's scene with plain WebGL, which keeps the page free of any 3D library: one
 * shader pair colours triangles, another lays a picture (a message, a 360° photo) on them.
 * Shapes paint over whatever was drawn before them, but for a 3D model's, which `hideBehind` sorts
 * by distance.
 * Everything it creates on the GL context is released by `dispose`, also when it fails to start.
 */

import type { Quaternion, Vector3 } from './headFrame.ts'
import type { Mesh } from './measureScene.ts'
import type { ColouredModel } from './modelFile.ts'

/** How far away the scene is drawn, in metres: well inside any headset's depth range, far enough to look at ease. */
export const sceneDistance = 10

const columns = 4
/** Where each column of a column-major 4 × 4 matrix starts. */
const rightColumn = 0
const upColumn = columns
const backColumn = 2 * columns
const placeColumn = 3 * columns

/**
 * Writes into `target` the column-major matrix taking a point to the view's clip space: turned
 * into the view's own frame, scaled by `distance`, then projected. Points are in whatever frame
 * `viewOrientation` is given in, which must be a unit quaternion.
 *
 * It runs for every view of every frame, so it works on plain numbers and allocates nothing.
 */
function turnedMatrix(projection: ArrayLike<number>, viewOrientation: Quaternion, distance: number, target: Float32Array): Float32Array {
    const { right: alongRight, up: alongUp, back: alongBack } = viewOrientation.vector
    const { scalar } = viewOrientation
    // Each row of the view orientation's rotation matrix is one axis of the given frame, turned
    // into the view's own frame: the rotation backward.
    const rightToRight = 1 - 2 * (alongUp * alongUp + alongBack * alongBack)
    const rightToUp = 2 * (alongRight * alongUp - alongBack * scalar)
    const rightToBack = 2 * (alongRight * alongBack + alongUp * scalar)
    const upToRight = 2 * (alongRight * alongUp + alongBack * scalar)
    const upToUp = 1 - 2 * (alongRight * alongRight + alongBack * alongBack)
    const upToBack = 2 * (alongUp * alongBack - alongRight * scalar)
    const backToRight = 2 * (alongRight * alongBack - alongUp * scalar)
    const backToUp = 2 * (alongUp * alongBack + alongRight * scalar)
    const backToBack = 1 - 2 * (alongRight * alongRight + alongUp * alongUp)

    for (let row = 0; row < columns; row += 1) {
        const fromRight = (projection[rightColumn + row] ?? 0) * distance
        const fromUp = (projection[upColumn + row] ?? 0) * distance
        const fromBack = (projection[backColumn + row] ?? 0) * distance

        target[rightColumn + row] = fromRight * rightToRight + fromUp * rightToUp + fromBack * rightToBack
        target[upColumn + row] = fromRight * upToRight + fromUp * upToUp + fromBack * upToBack
        target[backColumn + row] = fromRight * backToRight + fromUp * backToUp + fromBack * backToBack
        target[placeColumn + row] = projection[placeColumn + row] ?? 0
    }
    return target
}

/** Writes into `target` the matrix taking a direction to the view's clip space, pushed out to `sceneDistance`. */
export const clipMatrix = (
    projection: ArrayLike<number>,
    viewOrientation: Quaternion,
    target: Float32Array = new Float32Array(16),
): Float32Array => turnedMatrix(projection, viewOrientation, sceneDistance, target)

/**
 * Writes into `target` the matrix taking a place in metres to the view's clip space, for an eye at
 * `eye`; places, `eye` and `viewOrientation` are all in one frame.
 */
export function placeMatrix(
    projection: ArrayLike<number>,
    viewOrientation: Quaternion,
    eye: Vector3,
    target: Float32Array = new Float32Array(16),
): Float32Array {
    turnedMatrix(projection, viewOrientation, 1, target)

    for (let row = 0; row < columns; row += 1) {
        const eyeShift =
            (target[rightColumn + row] ?? 0) * eye.right + (target[upColumn + row] ?? 0) * eye.up + (target[backColumn + row] ?? 0) * eye.back

        target[placeColumn + row] = (projection[placeColumn + row] ?? 0) - eyeShift
    }
    return target
}

const colourVertexSource = `
attribute vec3 position;
attribute vec3 colour;
uniform mat4 clip;
varying vec3 shade;
void main() {
  shade = colour;
  gl_Position = clip * vec4(position, 1.0);
}`

const colourFragmentSource = `
precision mediump float;
varying vec3 shade;
void main() {
  gl_FragColor = vec4(shade, 1.0);
}`

const pictureVertexSource = `
attribute vec3 position;
attribute vec2 spot;
uniform mat4 clip;
varying vec2 place;
void main() {
  place = spot;
  gl_Position = clip * vec4(position, 1.0);
}`

const pictureFragmentSource = `
precision mediump float;
uniform sampler2D picture;
varying vec2 place;
void main() {
  gl_FragColor = texture2D(picture, place);
}`

/** A picture laid on triangles. The renderer keeps what it uploads by the surface itself, so its parts must not change. */
export interface PictureSurface {
    readonly picture: TexImageSource
    /** Three numbers of position per corner. */
    readonly corners: Float32Array
    /** Where each corner takes the picture from: across and down it, 0 to 1. */
    readonly spots: Float32Array
    /** Keeps smaller copies of the picture, so its details don't flicker when seen small. Both its sides must be powers of two. */
    readonly shrinks?: boolean
}

export interface Viewport {
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
}

export interface SceneRenderer {
    /** Clears the whole layer to black, so an eye without anything drawn sees nothing. */
    clear(framebuffer: WebGLFramebuffer | null, width: number, height: number): void
    draw(viewport: Viewport, matrix: Float32Array, mesh: Mesh): void
    /** Draws a model, which must not change: what is uploaded is kept by the model itself. */
    drawModel(viewport: Viewport, matrix: Float32Array, model: ColouredModel): void
    drawPicture(viewport: Viewport, matrix: Float32Array, surface: PictureSurface): void
    /**
     * Until turned off again, a shape hides behind those nearer the eye drawn since it was turned on.
     * Shapes drawn while it is off neither hide nor are hidden, so they always end up on top.
     */
    hideBehind(on: boolean): void
    /** Releases everything made on the context; the renderer draws nothing afterward. */
    dispose(): void
}

interface Program {
    readonly program: WebGLProgram
    readonly clip: WebGLUniformLocation
    readonly attributes: readonly number[]
}

interface MeshBuffers {
    readonly positions: WebGLBuffer
    readonly colours: WebGLBuffer
    version: number
}

interface ModelBuffers {
    readonly positions: WebGLBuffer
    readonly colours: WebGLBuffer
    readonly triangles: WebGLBuffer
}

interface SurfaceBuffers {
    readonly texture: WebGLTexture
    readonly corners: WebGLBuffer
    readonly spots: WebGLBuffer
}

/** A renderer for the context, or null when its shaders don't build. */
export function createSceneRenderer(gl: WebGLRenderingContext): SceneRenderer | null {
    const shaders: WebGLShader[] = []
    const programs: WebGLProgram[] = []
    const buffers: WebGLBuffer[] = []
    const textures: WebGLTexture[] = []
    const release = (): void => {
        for (const shader of shaders) gl.deleteShader(shader)

        for (const program of programs) gl.deleteProgram(program)

        for (const buffer of buffers) gl.deleteBuffer(buffer)

        for (const texture of textures) gl.deleteTexture(texture)
        shaders.length = 0
        programs.length = 0
        buffers.length = 0
        textures.length = 0
    }

    const compiled = (type: number, source: string): WebGLShader | null => {
        const shader = gl.createShader(type)

        if (shader === null) return null
        shaders.push(shader)
        gl.shaderSource(shader, source)
        gl.compileShader(shader)
        return gl.getShaderParameter(shader, gl.COMPILE_STATUS) === true ? shader : null
    }

    const linked = (vertexSource: string, fragmentSource: string, attributeNames: readonly string[]): Program | null => {
        const vertexShader = compiled(gl.VERTEX_SHADER, vertexSource)
        const fragmentShader = compiled(gl.FRAGMENT_SHADER, fragmentSource)

        if (vertexShader === null || fragmentShader === null) return null
        const program = gl.createProgram()

        programs.push(program)
        gl.attachShader(program, vertexShader)
        gl.attachShader(program, fragmentShader)
        gl.linkProgram(program)

        if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) return null
        const clip = gl.getUniformLocation(program, 'clip')
        const attributes = attributeNames.map((name) => gl.getAttribLocation(program, name))

        if (clip === null || attributes.some((location) => location < 0)) return null
        return { program, clip, attributes }
    }

    const colourProgram = linked(colourVertexSource, colourFragmentSource, ['position', 'colour'])
    const pictureProgram = colourProgram === null ? null : linked(pictureVertexSource, pictureFragmentSource, ['position', 'spot'])

    // A linked program keeps working without its shaders.
    for (const shader of shaders) gl.deleteShader(shader)
    shaders.length = 0

    if (colourProgram === null || pictureProgram === null) {
        release()
        return null
    }

    const createdBuffer = (): WebGLBuffer => {
        const buffer = gl.createBuffer()

        buffers.push(buffer)
        return buffer
    }
    const meshBuffers = new Map<Mesh, MeshBuffers>()
    const modelBuffers = new Map<ColouredModel, ModelBuffers>()
    const surfaceBuffers = new Map<PictureSurface, SurfaceBuffers>()
    let disposed = false

    const upload = (buffer: WebGLBuffer, values: Float32Array, usage: number = gl.DYNAMIC_DRAW): void => {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
        gl.bufferData(gl.ARRAY_BUFFER, values, usage)
    }
    const attribute = (buffer: WebGLBuffer, location: number, size: number): void => {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
        gl.enableVertexAttribArray(location)
        gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0)
    }

    /** The model's buffers, uploaded the first time it is drawn. */
    const buffersOf = (model: ColouredModel): ModelBuffers => {
        const held = modelBuffers.get(model)

        if (held !== undefined) return held
        const made = { positions: createdBuffer(), colours: createdBuffer(), triangles: createdBuffer() }

        modelBuffers.set(model, made)
        upload(made.positions, model.positions, gl.STATIC_DRAW)
        upload(made.colours, model.colours, gl.STATIC_DRAW)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, made.triangles)
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, model.triangles, gl.STATIC_DRAW)
        return made
    }

    /** The surface's texture, bound, and its buffers, uploaded the first time it is drawn. */
    const boundSurface = (surface: PictureSurface): SurfaceBuffers => {
        const held = surfaceBuffers.get(surface)

        gl.activeTexture(gl.TEXTURE0)

        if (held !== undefined) {
            gl.bindTexture(gl.TEXTURE_2D, held.texture)
            return held
        }
        const made = { texture: gl.createTexture(), corners: createdBuffer(), spots: createdBuffer() }

        textures.push(made.texture)
        surfaceBuffers.set(surface, made)
        gl.bindTexture(gl.TEXTURE_2D, made.texture)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, surface.shrinks === true ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, surface.picture)

        if (surface.shrinks === true) gl.generateMipmap(gl.TEXTURE_2D)
        upload(made.corners, surface.corners)
        upload(made.spots, surface.spots)
        return made
    }

    // All but a model is drawn back to front with nothing hidden, so the depth test starts off. Faces are never tested.
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.CULL_FACE)
    let usedProgram: WebGLProgram | null = null
    const use = ({ program, clip }: Program, viewport: Viewport, matrix: Float32Array): void => {
        gl.viewport(viewport.x, viewport.y, viewport.width, viewport.height)

        if (program !== usedProgram) {
            gl.useProgram(program)
            usedProgram = program
        }
        gl.uniformMatrix4fv(clip, false, matrix)
    }

    const [positionAt = 0, colourAt = 0] = colourProgram.attributes
    const [cornerAt = 0, spotAt = 0] = pictureProgram.attributes
    const pictureAt = gl.getUniformLocation(pictureProgram.program, 'picture')

    return {
        clear(framebuffer, width, height) {
            if (disposed) return
            gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
            gl.viewport(0, 0, width, height)
            gl.clearColor(0, 0, 0, 1)
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
        },
        draw(viewport, matrix, mesh) {
            if (disposed || mesh.count === 0) return
            let held = meshBuffers.get(mesh)

            if (held === undefined) {
                held = { positions: createdBuffer(), colours: createdBuffer(), version: -1 }
                meshBuffers.set(mesh, held)
            }
            use(colourProgram, viewport, matrix)

            if (held.version !== mesh.version) {
                upload(held.positions, mesh.positions.subarray(0, mesh.count * 3))
                upload(held.colours, mesh.colours.subarray(0, mesh.count * 3))
                held.version = mesh.version
            }
            attribute(held.positions, positionAt, 3)
            attribute(held.colours, colourAt, 3)
            gl.drawArrays(gl.TRIANGLES, 0, mesh.count)
        },
        drawModel(viewport, matrix, model) {
            if (disposed) return
            use(colourProgram, viewport, matrix)
            const held = buffersOf(model)

            attribute(held.positions, positionAt, 3)
            attribute(held.colours, colourAt, 3)
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, held.triangles)
            gl.drawElements(gl.TRIANGLES, model.triangles.length, gl.UNSIGNED_SHORT, 0)
        },
        hideBehind(on) {
            if (disposed) return

            if (on) gl.enable(gl.DEPTH_TEST)
            else gl.disable(gl.DEPTH_TEST)
        },
        drawPicture(viewport, matrix, surface) {
            if (disposed) return
            use(pictureProgram, viewport, matrix)
            const held = boundSurface(surface)

            gl.uniform1i(pictureAt, 0)
            attribute(held.corners, cornerAt, 3)
            attribute(held.spots, spotAt, 2)
            gl.drawArrays(gl.TRIANGLES, 0, surface.corners.length / 3)
        },
        dispose() {
            if (disposed) return
            disposed = true
            meshBuffers.clear()
            modelBuffers.clear()
            surfaceBuffers.clear()
            release()
        },
    }
}
