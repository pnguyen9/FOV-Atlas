/**
 * The Compare table's column ids, and the ones each tool shows until the visitor picks others.
 * `pages/columns.ts` says what each column holds; the ids live here so the visit's state can
 * start from the defaults without loading the table's code.
 */

import { hasViewArea, type Tool } from './submission.ts'

/** Every column the Compare table can show, across all tools. */
export const compareColumnIds = [
    'area',
    'highestHorizontal',
    'highestVertical',
    'highestWidth',
    'highestHeight',
    'diagonal',
    'outerCorner',
    'highestOverlap',
    'overlapShare',
    'overlapArea',
    'count',
    'meanHorizontal',
    'sigmaHorizontal',
    'meanVertical',
    'sigmaVertical',
    'meanOverlap',
    'sigmaOverlap',
    'meanWidth',
    'meanHeight',
    'renderedHorizontal',
    'renderedGap',
    'renderedWidth',
    'renderedHeight',
    'widthGap',
    'heightGap',
    'linkOverlap',
    'averagedHorizontal',
    'averagedGap',
    'averagedWidth',
    'averagedHeight',
    'averagedWidthGap',
    'averagedHeightGap',
] as const
export type CompareColumnId = (typeof compareColumnIds)[number]

/** A tool whose measures carry an area (see `viewArea.ts`) leads with its area columns. */
export const withArea = <Id extends CompareColumnId>(tool: Tool, ids: readonly Id[], areaIds: readonly (Id | 'area')[] = ['area']): (Id | 'area')[] =>
    hasViewArea(tool) ? [...areaIds, ...ids] : [...ids]

const defaultIds: ReadonlyMap<Tool, readonly CompareColumnId[]> = new Map([
    ['atlas', ['highestHorizontal', 'highestVertical', 'diagonal', 'highestOverlap', 'count', 'renderedHorizontal', 'renderedGap']],
    ['vrhp', ['highestWidth', 'highestHeight', 'highestHorizontal', 'highestVertical', 'outerCorner', 'count', 'widthGap']],
    ['wimfov', ['highestHorizontal', 'highestVertical', 'diagonal', 'highestOverlap', 'overlapShare', 'count']],
    ['testhmd', ['highestHorizontal', 'highestVertical', 'count', 'averagedHorizontal']],
])

/** The columns shown for the tool until the visitor picks others. */
export const defaultColumnsFor = (tool: Tool): CompareColumnId[] => withArea(tool, defaultIds.get(tool) ?? [])
