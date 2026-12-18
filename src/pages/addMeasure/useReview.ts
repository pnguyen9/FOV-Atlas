/**
 * The last step of the measure form: the answers once more, the prefilled GitHub issue, and
 * "Compare only", which adds the measure to this tab's tables and radar (see `localMeasures.ts`)
 * and then shows it where the visitor chooses.
 */

import { computed, inject, ref, type ComputedRef, type Ref } from 'vue'
import { useMessages } from '../../i18n/useMessages.ts'
import { otherHeadset } from '../../lib/headsets.ts'
import { renderIssueBody } from '../../lib/issueForm.ts'
import { draftOutcome, type IssueResult, type KeptMeasureResult, type MeasureDraft } from '../../lib/measureDraft.ts'
import { useLocalMeasures } from '../../state/localMeasures.ts'
import { startOverKey } from './draftContext.ts'
import { issueProblemWords } from './draftProblemWords.ts'
import { summaryRows, type SummaryRow } from './reviewSummary.ts'

export interface Review {
    readonly summary: ComputedRef<readonly SummaryRow[]>
    readonly issue: ComputedRef<IssueResult>
    /** Why the issue can't be opened, empty when it can. */
    readonly issueProblem: ComputedRef<string>
    readonly issueBody: ComputedRef<string>
    readonly publishIntro: ComputedRef<string>
    readonly kept: ComputedRef<KeptMeasureResult>
    /** A model the catalog lacks has no headset page or Compare row to show the measure in. */
    readonly listedHeadset: ComputedRef<boolean>
    /** The number the measure was added under, once added. */
    readonly added: Readonly<Ref<number | null>>
    readonly compareOnly: () => void
    /** Picks the added measure in Compare, as the visitor goes there. */
    readonly showAdded: () => void
    /** Empties the form for another measure, on the "Add a measure" page only. */
    readonly startOver: (() => void) | null
}

export function useReview(draft: MeasureDraft): Review {
    const messages = useMessages()
    const words = messages.addMeasure.review
    const outcome = computed(() => draftOutcome(draft))
    const issue = computed(() => outcome.value.issue)
    const kept = computed(() => outcome.value.kept)
    const { addLocalMeasure, compareLocalMeasure } = useLocalMeasures()
    const added = ref<number | null>(null)
    const readsWimfovLater = computed(() => issue.value.ok && issue.value.fields['wimfov-link'] !== '')

    return {
        summary: computed(() => summaryRows(messages, draft)),
        issue,
        issueProblem: computed(() => (issue.value.ok ? '' : issueProblemWords(messages.addMeasure, issue.value.error))),
        issueBody: computed(() => (issue.value.ok ? renderIssueBody(issue.value.fields) : '')),
        publishIntro: computed(() => (readsWimfovLater.value ? words.publishIntroWimfov : words.publishIntro)),
        kept,
        listedHeadset: computed(() => draft.headset !== otherHeadset),
        added,
        compareOnly: () => {
            if (kept.value.ok) added.value = addLocalMeasure(kept.value.submission)
        },
        showAdded: () => {
            if (added.value !== null) compareLocalMeasure(added.value)
        },
        startOver: inject(startOverKey, null),
    }
}
