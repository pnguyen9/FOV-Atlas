/** The Contributor page's tables: one per measuring tool the person measured with, in the site's tool order. */

import { measureListCells, measureListColumnsFor, type Column, type MeasureListCell } from '../columns.ts'
import { sentDetailsOf } from '../measures/sentDetails.ts'
import { headsetName } from '../../components/headsetName.ts'
import { wordsFor, type Messages } from '../../i18n/messages.ts'
import { routeHref } from '../../lib/hashRoute.ts'
import type { ContributorEntry } from '../../lib/siteData.ts'
import { tuningOf } from '../../lib/storeSchema.ts'
import { tools, type Tool } from '../../lib/submission.ts'

export interface ContributorRow {
  readonly issue: number
  /** The headset's name. */
  readonly headset: string
  /** The headset's page, opening with this measure ticked. */
  readonly href: string
  readonly figures: MeasureListCell[]
  readonly tuning: string
  /** The day the issue was opened, or a dash when the data does not say. */
  readonly created: string
  readonly toolLink: string | null
}

export interface ContributorGroup {
  readonly tool: Tool
  readonly columns: Column[]
  readonly rows: ContributorRow[]
}

export const contributorGroupsOf = (
  entries: readonly ContributorEntry[],
  words: Pick<Messages, 'measureList' | 'measureLabels'>,
): ContributorGroup[] =>
  tools
    .map((tool) => ({
      tool,
      columns: measureListColumnsFor(tool, words.measureList),
      rows: entries
        .filter((listed) => listed.tool === tool)
        .map(({ issue, headset, entry }) => {
          const { created, toolLink } = sentDetailsOf(entry)
          return {
            issue,
            headset: headsetName({ headset }),
            href: routeHref({ page: 'headset', headset, measure: { tool, issue } }),
            figures: measureListCells(entry.submission),
            tuning: wordsFor(words.measureLabels.tunings, tuningOf(entry.submission)),
            created: created ?? '—',
            toolLink,
          }
        }),
    }))
    .filter((group) => group.rows.length > 0)
