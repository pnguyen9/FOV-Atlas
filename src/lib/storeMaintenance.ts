/**
 * Jobs a maintainer runs over the whole store when its format changes: rebuilding the contributor
 * files and the aggregates from the pages, and dating entries stored without a creation date.
 */

import { pagePath } from './storeLayout.ts'
import { emptyContributor, isIssueTimestamp, listedEntriesOf, type ContributorMeasures, type Page } from './storeSchema.ts'
import { serializePage } from './storeSerialization.ts'
import { storedPages, writeAggregate, writeContributor, type DataFiles } from './storeFiles.ts'
import { withContributorMeasure, withEntry } from './storeUpdates.ts'

/**
 * Rebuilds every person's contributor file from the published pages, for when the files are
 * first written or their format changes. Returns how many files were written.
 */
export function rebuildContributors(files: DataFiles): number {
    const byLogin = new Map<string, ContributorMeasures>()

    for (const { tool, headset, pages } of storedPages(files)) {
        for (const page of pages) {
            for (const { issue, entry } of listedEntriesOf(page)) {
                const login = entry.author.toLowerCase()
                const contributor = byLogin.get(login) ?? emptyContributor(entry.author)

                byLogin.set(login, withContributorMeasure(contributor, entry.author, issue, { tool, headset, page: page.page }))
            }
        }
    }

    for (const contributor of byLogin.values()) writeContributor(files, contributor)
    return byLogin.size
}

export interface Backfill {
    /** The issues whose entries now carry their creation date. */
    readonly dated: readonly number[]
    /** The issues whose date could not be had or was not a valid timestamp; their entries stay as they were. */
    readonly undated: readonly number[]
}

/**
 * Gives every stored entry without a creation date the one `createdOf` finds for its issue.
 * Whatever `createdOf` answers is checked with `isIssueTimestamp`. Every date is collected before
 * any page is written, so a failing `createdOf` leaves the files untouched.
 */
export async function backfillCreated(files: DataFiles, createdOf: (issue: number) => Promise<unknown>): Promise<Backfill> {
    const dated: number[] = []
    const undated: number[] = []
    const changedPages: Page[] = []

    for (const page of storedPages(files).flatMap(({ pages }) => pages)) {
        let updated = page

        for (const { issue, entry } of listedEntriesOf(page)) {
            if (entry.created !== undefined) continue
            const created = await createdOf(issue)

            if (!isIssueTimestamp(created)) {
                undated.push(issue)
                continue
            }
            const { author, submission } = entry

            updated = withEntry(updated, issue, { author, created, submission })
            dated.push(issue)
        }

        if (updated !== page) changedPages.push(updated)
    }

    for (const page of changedPages) files.write(pagePath(page.tool, page.headset, page.page), serializePage(page))
    return { dated, undated }
}

/**
 * Rebuilds every headset's aggregate from its pages, for when the aggregate format changes and
 * the site's code and data must ship together. Returns how many aggregates were written.
 */
export function rebuildAggregates(files: DataFiles): number {
    const headsets = storedPages(files)

    for (const { tool, headset, pages } of headsets) writeAggregate(files, tool, headset, pages)
    return headsets.length
}
