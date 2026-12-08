/**
 * Loading the figures Compare shows: each headset's aggregate with one tool and each model's
 * averaged rendered field of view.
 */

import type { RenderedAverage } from '../lib/renderedAverage.ts'
import type { Loaded } from '../lib/publishedFiles.ts'
import type { DataSource } from '../lib/siteData.ts'
import type { Tool } from '../lib/submission.ts'
import type { Aggregate, DataIndex } from '../lib/storeSchema.ts'

export interface FiguresRequest {
  readonly dataIndex: DataIndex
  readonly tool: Tool
  readonly headsets: readonly string[]
  /** Whether to load each headset model's averaged rendered field of view as well. */
  readonly averages: boolean
}

export interface LoadedFigures {
  /** By headset, in the order requested. */
  readonly aggregates: ReadonlyMap<string, Loaded<Aggregate>>
  /** By headset, a loaded null for a model that has none; empty unless requested. */
  readonly averages: ReadonlyMap<string, Loaded<RenderedAverage | null>>
}

async function byHeadset<Value>(headsets: readonly string[], load: (headset: string) => Promise<Value>): Promise<ReadonlyMap<string, Value>> {
  return new Map(await Promise.all(headsets.map(async (headset) => [headset, await load(headset)] as const)))
}

export async function loadToolFigures(
  { loadFigures, loadRenderedAverage }: DataSource,
  { dataIndex, tool, headsets, averages }: FiguresRequest,
): Promise<LoadedFigures> {
  const [loadedAggregates, loadedAverages] = await Promise.all([
    byHeadset(headsets, (headset) => loadFigures(dataIndex, tool, headset)),
    byHeadset(averages ? headsets : [], (headset) => loadRenderedAverage(dataIndex, headset)),
  ])
  return { aggregates: loadedAggregates, averages: loadedAverages }
}
