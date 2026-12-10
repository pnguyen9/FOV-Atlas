/** What the measure lists say of when and how a measure was sent, next to its sender and issue. */

import { issueDateOf, type StoredEntry } from '../../lib/storeSchema.ts'
import { toolResultLinkOf } from '../../lib/toolLink.ts'

export interface SentDetails {
    /** The day the issue was opened, or null when the data does not say. */
    readonly created: string | null
    /** The tool's own page of a measure sent as a link, or null. */
    readonly toolLink: string | null
}

export const sentDetailsOf = (entry: StoredEntry): SentDetails => ({
    created: entry.created === undefined ? null : issueDateOf(entry.created),
    toolLink: toolResultLinkOf(entry.submission),
})
