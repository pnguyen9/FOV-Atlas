import { defaultColumnsFor } from '../../src/pages/compare/columns'
import { compareStateKey, createCompareState, type CompareState } from '../../src/state/compareState'
import { createLocalMeasures, localMeasuresKey, type LocalMeasures } from '../../src/state/localMeasures'

/** The state the app root provides, fresh for one test. */
export interface VisitState {
  readonly compareState: CompareState
  readonly localMeasures: LocalMeasures
  /** For `mount`'s `global.provide`. */
  readonly provide: Record<symbol, unknown>
}

export function freshVisitState(): VisitState {
  const compareState = createCompareState({ defaultColumnsFor })
  const localMeasures = createLocalMeasures(compareState)
  return {
    compareState,
    localMeasures,
    provide: { [compareStateKey as symbol]: compareState, [localMeasuresKey as symbol]: localMeasures },
  }
}
