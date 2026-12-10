/**
 * The tool's own page for a measure sent as a link: the VR Headset Picker results or the WIMFOV
 * read-only result it was read from. The stored value was checked when the issue was accepted and
 * is checked again here, since it becomes a link on the site.
 */

import type { Submission } from './submission.ts'
import { vrhpResultsLink } from './vrhpLink.ts'
import { parseWimfovLink, wimfovResultLink } from './wimfov.ts'

/** Null for a measure that came from no link, or whose stored link data is malformed. */
export function toolResultLinkOf({ tool, provenance }: Pick<Submission, 'tool' | 'provenance'>): string | null {
    const { input, linkData } = provenance

    if (input !== 'link' || linkData === null) return null

    if (tool === 'vrhp') return vrhpResultsLink(linkData)

    if (tool !== 'wimfov') return null
    const link = wimfovResultLink(linkData)

    return parseWimfovLink(link).ok ? link : null
}
