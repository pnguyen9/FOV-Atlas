/**
 * What the measure uses from the browser: its WebXR, a WebGL context to draw in the headset, and
 * the storage that remembers the answer mode. The app root binds them to the browser once, so the
 * Measure page can be tested with a fake headset. Only types come from the library here, which
 * keeps the measuring code out of the bundle every page loads.
 */

import { inject, type InjectionKey } from 'vue'
import type { AnswerModeStorage } from '../lib/answerModeMemory.ts'
import type { MeasureEnvironment, XrSystemLike } from '../lib/webxrMeasure.ts'

export interface MeasureBrowser {
  /** Undefined in a browser without WebXR. */
  readonly xr: XrSystemLike | undefined
  /** WebXR with a WebGL context made on `canvas`, or null when the browser can't draw in a headset. */
  readonly environmentOn: (canvas: HTMLCanvasElement) => MeasureEnvironment | null
  /** Null when the browser refuses access to its storage. */
  readonly answerModeStorage: AnswerModeStorage | null
}

export const measureBrowserKey: InjectionKey<MeasureBrowser> = Symbol('measure browser')

export function useMeasureBrowser(): MeasureBrowser {
  const browser = inject(measureBrowserKey)
  if (browser === undefined) throw new Error('No measure browser was provided: the app root provides it under `measureBrowserKey`')
  return browser
}
