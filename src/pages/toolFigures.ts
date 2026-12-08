/**
 * The figures Compare and the headset page show: loading each headset's aggregate with one tool and
 * each model's averaged rendered field of view, the aggregates through the soft filters, each
 * headset's row of figures, and how many measures the filters let through.
 */

import type { CompareRow } from './columns.ts'
import { combineCells, figuresOfCombined, type Combined, type Filters } from '../lib/fovStats.ts'
import type { RenderedAverage } from '../lib/renderedAverage.ts'
import { loadedValue, type Loaded } from '../lib/publishedFiles.ts'
import type { DataSource } from '../lib/siteData.ts'
import { toolNameOf, type Tool } from '../lib/submission.ts'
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

/** An aggregate through the soft filters; null while it loads or when it couldn't be loaded. */
export function filteredAggregate(loaded: Loaded<Aggregate> | null | undefined, filters: Filters): Combined | null {
  const aggregate = loadedValue(loaded)
  return aggregate === null ? null : combineCells(aggregate, filters)
}

export interface CompareRowRequest {
  readonly headset: string
  readonly name: string
  readonly aggregate: Loaded<Aggregate> | null | undefined
  /** The aggregate through the soft filters; null while it loads or when it couldn't be loaded. */
  readonly combined: Combined | null
  readonly averaged: RenderedAverage | null
}

/** A headset's figures as a Compare row: the filtered ones, and the count of all its measures. */
export const compareRowOf = ({ headset, name, aggregate, combined, averaged }: CompareRowRequest): CompareRow => ({
  key: headset,
  headset,
  name,
  figures: combined === null ? null : figuresOfCombined(combined),
  total: loadedValue(aggregate)?.count ?? 0,
  averaged,
})

/** What the filter panel says it lets through: of the rows' measures with the tool, how many match. */
export interface FilterCounts {
  readonly matching: number
  readonly total: number
  readonly toolName: string
}

export const filterCountsOf = (tool: Tool, rows: readonly CompareRow[]): FilterCounts => ({
  matching: rows.reduce((total, row) => total + (row.figures?.count ?? 0), 0),
  total: rows.reduce((total, row) => total + row.total, 0),
  toolName: toolNameOf(tool),
})
