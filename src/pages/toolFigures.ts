/**
 * Loading the figures the pages show, shared by Compare and the headset page: each headset's
 * aggregate with one tool, each model's averaged rendered field of view, and the guard that keeps
 * only the answer to the latest request.
 */

import { onScopeDispose, watch } from 'vue'
import type { RenderedAverage } from '../lib/renderedAverage.ts'
import { loadFigures, loadRenderedAverage, type Loaded } from '../lib/siteData.ts'
import type { Tool } from '../lib/submission.ts'
import type { Aggregate, DataIndex } from '../lib/submissionStore.ts'

export interface FiguresRequest {
  readonly dataIndex: DataIndex
  /** The tool whose aggregates are wanted; null loads none. */
  readonly tool: Tool | null
  readonly headsets: readonly string[]
  /** Whether to load each headset model's averaged rendered field of view as well. */
  readonly averages: boolean
}

export interface LoadedFigures {
  /** By headset, in the order requested; empty without a tool. */
  readonly aggregates: ReadonlyMap<string, Loaded<Aggregate>>
  /** By headset, a loaded null for a model that has none; empty unless requested. */
  readonly averages: ReadonlyMap<string, Loaded<RenderedAverage | null>>
}

async function byHeadset<Value>(headsets: readonly string[], load: (headset: string) => Promise<Value>): Promise<ReadonlyMap<string, Value>> {
  return new Map(await Promise.all(headsets.map(async (headset) => [headset, await load(headset)] as const)))
}

export async function loadToolFigures({ dataIndex, tool, headsets, averages }: FiguresRequest): Promise<LoadedFigures> {
  const [loadedAggregates, loadedAverages] = await Promise.all([
    tool === null ? new Map<string, Loaded<Aggregate>>() : byHeadset(headsets, (headset) => loadFigures(dataIndex, tool, headset)),
    byHeadset(averages ? headsets : [], (headset) => loadRenderedAverage(dataIndex, headset)),
  ])
  return { aggregates: loadedAggregates, averages: loadedAverages }
}

export interface KeyedLoadOptions<Key, Answer> {
  /** What is wanted now, null for nothing; each change of its result starts a load. */
  readonly key: () => Key | null
  readonly load: (key: Key) => Promise<Answer>
  /** Called on each change of the key, null included, before its load starts. */
  readonly onWanted?: (key: Key | null) => void
  /** Called with the answer to the latest key only, compared by identity, and never once the scope has ended. */
  readonly onLoaded: (answer: Answer, key: Key) => void | Promise<void>
}

/** Loads for each key the page asks for, dropping the answers to keys it has since left. */
export function useKeyedLoad<Key, Answer>({ key, load, onWanted, onLoaded }: KeyedLoadOptions<Key, Answer>): void {
  let wanted: Key | null = null
  let disposed = false
  onScopeDispose(() => {
    disposed = true
  })

  watch(
    key,
    async (requested) => {
      wanted = requested
      onWanted?.(requested)
      if (requested === null) return
      const answer = await load(requested)
      if (!disposed && wanted === requested) await onLoaded(answer, requested)
    },
    { immediate: true },
  )
}
