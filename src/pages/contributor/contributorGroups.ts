/**
 * The Contributor page's tables: one per measuring tool the person measured with, in the site's
 * tool order, each with the columns its header sorts by.
 */

import { measureListCells, measureListSortColumnsFor, type MeasureListCell, type MeasureListSortColumn } from '../columns.ts'
import { sentDetailsOf } from '../measures/sentDetails.ts'
import { headsetName } from '../../components/headsetName.ts'
import { wordsFor, type Messages } from '../../i18n/messages.ts'
import { routeHref } from '../../lib/hashRoute.ts'
import type { ContributorEntry } from '../../lib/siteData.ts'
import { tuningOf } from '../../lib/storeSchema.ts'
import { tools, type Submission, type Tool } from '../../lib/submission.ts'

export interface ContributorRow {
  readonly issue: number
  readonly submission: Submission
  /** The headset's name. */
  readonly headset: string
  /** The headset's page, opening with this measure ticked. */
  readonly href: string
  readonly figures: readonly MeasureListCell[]
  readonly tuning: string
  /** The day the issue was opened, or null when the data does not say. */
  readonly created: string | null
  readonly toolLink: string | null
}

export type ContributorColumn = MeasureListSortColumn<ContributorRow>

export interface ContributorGroup {
  readonly tool: Tool
  readonly columns: readonly ContributorColumn[]
  /** Every measure of the person with the tool, newest first, filters aside. */
  readonly rows: readonly ContributorRow[]
}

export type ContributorWords = Pick<Messages, 'contributor' | 'measureList' | 'measureLabels'>

/** A table's columns for the tool, in table order: the day sent and the issue sort newest first. */
export function contributorColumnsFor(tool: Tool, { contributor, measureList, measureLabels }: ContributorWords): ContributorColumn[] {
  const labels = contributor.columns
  return [
    { id: 'headset', label: labels.headset, words: true, value: (row) => row.headset },
    ...measureListSortColumnsFor<ContributorRow>(tool, measureList),
    { id: 'tuning', label: measureLabels.attributes.tuning, words: true, value: (row) => row.tuning },
    { id: 'sent', label: labels.sent, words: false, value: (row) => row.created ?? undefined },
    { id: 'issue', label: labels.issue, words: false, value: (row) => row.issue },
  ]
}

export const contributorGroupsOf = (entries: readonly ContributorEntry[], words: ContributorWords): ContributorGroup[] =>
  tools
    .map((tool) => ({
      tool,
      columns: contributorColumnsFor(tool, words),
      rows: entries
        .filter((listed) => listed.tool === tool)
        .map(({ issue, headset, entry }) => ({
          issue,
          submission: entry.submission,
          headset: headsetName({ headset }),
          href: routeHref({ page: 'headset', headset, measure: { tool, issue } }),
          figures: measureListCells(entry.submission),
          tuning: wordsFor(words.measureLabels.tunings, tuningOf(entry.submission)),
          ...sentDetailsOf(entry),
        })),
    }))
    .filter((group) => group.rows.length > 0)
