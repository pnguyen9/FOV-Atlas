/**
 * The "Add a measure" page's form: its draft, the steps it lists, and starting afresh, empty or
 * from a saved measure, on the furthest step the new draft reaches.
 */

import { computed, reactive, ref, type ComputedRef, type Ref } from 'vue'
import { allSteps, emptyDraft, finishSteps, savedDraft, type MeasureDraft, type StepIndex } from '../../lib/measureDraft.ts'
import type { KeptSubmission } from '../../lib/submission.ts'

export interface AddMeasureFlow {
    readonly draft: MeasureDraft
    /** Every step for a new measure; a saved one's tool and values are known already. */
    readonly stepIndices: ComputedRef<readonly StepIndex[]>
    /** Changes whenever the form starts afresh, to key the steps by. */
    readonly wizardKey: Readonly<Ref<number>>
    readonly startOver: () => void
    readonly openSaved: (saved: KeptSubmission) => void
}

export function useAddMeasureFlow(): AddMeasureFlow {
    const draft = reactive(emptyDraft())
    const wizardKey = ref(0)

    function startWith(next: MeasureDraft): void {
        Object.assign(draft, next)
        wizardKey.value += 1
    }

    return {
        draft,
        stepIndices: computed(() => (draft.saved === null ? allSteps : finishSteps)),
        wizardKey,
        startOver: () => {
            startWith(emptyDraft())
        },
        openSaved: (saved) => {
            startWith(savedDraft(saved))
        },
    }
}
