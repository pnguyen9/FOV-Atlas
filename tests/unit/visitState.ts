import { messages } from '../../src/i18n/generated/en'
import { messagesKey } from '../../src/i18n/useMessages'
import type { PublishedFiles } from '../../src/lib/publishedFiles'
import { compareStateKey, createCompareState, type CompareState } from '../../src/state/compareState'
import { createLocalMeasures, localMeasuresKey, type LocalMeasures } from '../../src/state/localMeasures'
import { measureBrowserKey, type MeasureBrowser } from '../../src/state/measureBrowser'
import { providedFiles } from './serveSite'

/** The messages `main.ts` provides to the app, for `mount`'s `global.provide`. */
export const providedMessages: Record<symbol, unknown> = { [messagesKey as symbol]: messages }

/** The state the app root provides, fresh for one test. */
export interface VisitState {
  readonly compareState: CompareState
  readonly localMeasures: LocalMeasures
  /** For `mount`'s `global.provide`. */
  readonly provide: Record<symbol, unknown>
}

/** With `publishedFiles`, from `serveSite`, the pages read the site's data from them. */
export function freshVisitState(publishedFiles?: PublishedFiles): VisitState {
  const compareState = createCompareState()
  const localMeasures = createLocalMeasures(compareState)
  return {
    compareState,
    localMeasures,
    provide: {
      [compareStateKey as symbol]: compareState,
      [localMeasuresKey as symbol]: localMeasures,
      ...providedMessages,
      ...(publishedFiles === undefined ? {} : providedFiles(publishedFiles)),
    },
  }
}

/**
 * What the Measure page reaches in the browser, for `mount`'s `global.provide`: by default a
 * browser without WebXR that can't draw in a headset and refuses its storage.
 */
export const providedMeasureBrowser = (browser: Partial<MeasureBrowser> = {}): Record<symbol, unknown> => ({
  [measureBrowserKey as symbol]: { xr: () => Promise.resolve(undefined), environmentOn: () => Promise.resolve(null), answerModeStorage: () => null, ...browser } satisfies MeasureBrowser,
})
