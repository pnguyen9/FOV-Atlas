import type { PublishedFiles } from '../../src/lib/publishedFiles'
import { compareStateKey, createCompareState, type CompareState } from '../../src/state/compareState'
import { createLocalMeasures, localMeasuresKey, type LocalMeasures } from '../../src/state/localMeasures'
import { publishedFilesKey } from '../../src/state/publishedFiles'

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
      ...(publishedFiles === undefined ? {} : { [publishedFilesKey as symbol]: publishedFiles }),
    },
  }
}
