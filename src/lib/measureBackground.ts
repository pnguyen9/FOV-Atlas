/**
 * What the wearer sees behind the line: black at the start of every measure, or one of the "what
 * you see" scenes, picked one after another with a target in the headset. A scene stays in place
 * in the room while the head turns; ticked still, it moves with the head and keeps its middle on
 * the dot, as the flat picture on the site shows it. Before the questions start, the scene can be
 * left alone in view, with one faint target bringing the rest back.
 */

import { cornerTarget, type AnswerTarget } from './answerTargets.ts'
import type { Vector3 } from './headFrame.ts'
import { sceneNames, type SceneName } from './scene.ts'
import type { Background } from './submission.ts'

export type BackgroundChoice = 'black' | SceneName
const choices: readonly BackgroundChoice[] = ['black', ...sceneNames]

/** Where a scene sits in the room: the point its viewer stands at, and the way they face. */
export interface SceneAnchor {
    /** In degrees toward the left, as `yawOf` gives it. */
    readonly facing: number
    readonly position: Vector3
}

export interface BackgroundState {
    readonly choice: BackgroundChoice
    /** Whether the scene moves with the head. */
    readonly still: boolean
    /** Whether the scene is alone in view: no dot, and no target but the one bringing them back. */
    readonly bare: boolean
    readonly anchor: SceneAnchor
    /** Whether any answer was given over a scene, answers undone since included. */
    readonly answeredOverScene: boolean
}

export const startingBackground: BackgroundState = {
    choice: 'black',
    still: false,
    bare: false,
    anchor: { facing: 0, position: { right: 0, up: 0, back: 0 } },
    answeredOverScene: false,
}

/** The next background, its scene placed around `anchor`, with the dot and the targets in view. */
export function nextBackground(state: BackgroundState, anchor: SceneAnchor): BackgroundState {
    const choice = choices.at((choices.indexOf(state.choice) + 1) % choices.length) ?? 'black'

    return { ...state, choice, anchor, bare: false }
}

export const stillToggled = (state: BackgroundState): BackgroundState => ({ ...state, still: !state.still })

export const bareToggled = (state: BackgroundState): BackgroundState => ({ ...state, bare: !state.bare })

/** The state after a Yes or No given over the background shown. */
export const afterAnswer = (state: BackgroundState): BackgroundState =>
    state.choice === 'black' || state.answeredOverScene ? state : { ...state, answeredOverScene: true }

/** What the finished measure records. */
export const recordedBackground = (state: BackgroundState): Background => (state.answeredOverScene ? 'scene' : 'black')

/** The target picking the next background and, while a scene shows, the box keeping it still. */
export function backgroundTargets(state: BackgroundState, facing: number): AnswerTarget[] {
    const next = cornerTarget('background', facing)

    return state.choice === 'black' ? [next] : [next, { ...cornerTarget('still', facing), ticked: state.still }]
}

/** The target leaving the scene alone in view, faint once it is. */
export const bareTarget = (state: BackgroundState, facing: number): AnswerTarget => ({ ...cornerTarget('bare', facing), faint: state.bare })
