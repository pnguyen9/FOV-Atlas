/**
 * What the submission workflow does with one GitHub event: store a submitted measure, replace it
 * when its issue is edited, or remove it when the issue author comments `/withdraw`. A measure of
 * a headset missing from the catalog is checked but not stored; the issue waits for a maintainer,
 * who adds the model, sets the issue's headset to its id, and the edit or a `/recheck` comment
 * from a maintainer processes it again.
 *
 * Every change to a FOV Atlas measure also rebuilds the model's averaged
 * rendered field of view (`renderedAverage.ts`). A new measure whose headset reports drawing far
 * from that average is still stored; the issue is flagged for a maintainer to look at.
 */

import { acceptedComment, invalidComment, newHeadsetComment, notFoundComment, withdrawnComment } from './actionComments.ts'
import { otherHeadset } from './headsets.ts'
import { parseIssueBody, type ParseOptions } from './issueForm.ts'
import { locationOf, removeIssue, store, type DataFiles } from './storeFiles.ts'
import type { ActionEvent } from './submissionEvent.ts'

export type Outcome = 'accepted' | 'invalid' | 'new-headset' | 'withdrawn' | 'not-found'
export interface ActionResult {
    readonly outcome: Outcome
    /** The comment posted on the issue. */
    readonly message: string
    readonly commitMessage: string
    /** An accepted measure whose rendered field of view differs from its model's average. */
    readonly renderedDiffers: boolean
}

export function runAction(event: ActionEvent, files: DataFiles, options: ParseOptions = {}): ActionResult {
    if (event.kind === 'withdraw') {
        return removeIssue(files, event.issue)
            ? { outcome: 'withdrawn', message: withdrawnComment, commitMessage: `Withdraw submission #${String(event.issue)}`, renderedDiffers: false }
            : { outcome: 'not-found', message: notFoundComment, commitMessage: '', renderedDiffers: false }
    }
    const parsed = parseIssueBody(event.body, options)
    const keepsAccepted = (): boolean => locationOf(files, event.issue) !== null

    if (!parsed.ok) {
        return { outcome: 'invalid', message: invalidComment(parsed.error, keepsAccepted()), commitMessage: '', renderedDiffers: false }
    }
    const { submission } = parsed

    if (submission.headset === otherHeadset) {
        return { outcome: 'new-headset', message: newHeadsetComment(keepsAccepted()), commitMessage: '', renderedDiffers: false }
    }
    const differences = store(files, event.issue, event.author, event.created, submission)

    return {
        outcome: 'accepted',
        message: acceptedComment(submission, differences),
        commitMessage: `Store submission #${String(event.issue)} (${submission.tool}/${submission.headset})`,
        renderedDiffers: differences.length > 0,
    }
}
