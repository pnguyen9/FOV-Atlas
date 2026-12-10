/**
 * The Contributor page's tables: one per measuring tool the person measured with, in the site's
 * tool order, each with the columns its header sorts by. Beside the tool's figures, a table has a
 * column for each attribute the soft filters choose by, so no measure is hidden for a reason its
 * row doesn't show; the free text a measure carries is in its details.
 */

import { measureListCells, measureListSortColumnsFor, type MeasureListCell, type MeasureListSortColumn } from '../columns.ts'
import { attributeColumnsOf, renderedColumnOf } from '../measures/attributeColumns.ts'
import { sentDetailsOf, type SentDetails } from '../measures/sentDetails.ts'
import { measureDetailsOf, type MeasureDetail } from './measureDetails.ts'
import { headsetName } from '../../components/headsetName.ts'
import type { Messages } from '../../i18n/messages.ts'
import { routeHref } from '../../lib/hashRoute.ts'
import type { ContributorEntry } from '../../lib/siteData.ts'
import { tools, type Submission, type Tool } from '../../lib/submission.ts'

export interface ContributorRow extends SentDetails {
    readonly issue: number
    readonly submission: Submission
    /** The headset's name. */
    readonly headset: string
    /** The headset's page, opening with this measure ticked. */
    readonly href: string
    readonly figures: readonly MeasureListCell[]
    /** What the row shows on demand; none for a measure without free text. */
    readonly details: readonly MeasureDetail[]
}

export type ContributorColumn = MeasureListSortColumn<ContributorRow>

export interface ContributorGroup {
    readonly tool: Tool
    readonly columns: readonly ContributorColumn[]
    /** Every measure of the person with the tool, newest first, filters aside. */
    readonly rows: readonly ContributorRow[]
}

export type ContributorWords = Pick<Messages, 'contributor' | 'measureList' | 'measureLabels' | 'ceiling' | 'addMeasure'>

const submissionOf = (row: ContributorRow): Submission => row.submission

/** A table's columns for the tool, in the order of a headset page's list: the day sent and the issue sort newest first. */
export function contributorColumnsFor(tool: Tool, words: ContributorWords): ContributorColumn[] {
    const labels = words.contributor.columns

    return [
        { id: 'headset', label: labels.headset, words: true, value: (row) => row.headset },
        ...attributeColumnsOf(submissionOf, words),
        ...measureListSortColumnsFor<ContributorRow>(tool, words.measureList),
        renderedColumnOf(submissionOf, words),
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
                .map(({ issue, headset, entry }) => {
                    const name = headsetName({ headset })

                    return {
                        issue,
                        submission: entry.submission,
                        headset: name,
                        href: routeHref({ page: 'headset', headset, measure: { tool, issue } }),
                        figures: measureListCells(entry.submission),
                        details: measureDetailsOf(entry.submission, name, words),
                        ...sentDetailsOf(entry),
                    }
                }),
        }))
        .filter((group) => group.rows.length > 0)
