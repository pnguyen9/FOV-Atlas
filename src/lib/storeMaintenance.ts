/**
 * Jobs a maintainer runs over the whole store when its format changes: rebuilding the contributor
 * files and the aggregates from the pages.
 */

import { emptyContributor, listedEntriesOf, type ContributorMeasures } from './storeSchema.ts'
import { storedPages, writeAggregate, writeContributor, type DataFiles } from './storeFiles.ts'
import { withContributorMeasure } from './storeUpdates.ts'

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

/**
 * Rebuilds every headset's aggregate from its pages, for when the aggregate format changes and
 * the site's code and data must ship together. Returns how many aggregates were written.
 */
export function rebuildAggregates(files: DataFiles): number {
    const headsets = storedPages(files)

    for (const { tool, headset, pages } of headsets) writeAggregate(files, tool, headset, pages)
    return headsets.length
}
