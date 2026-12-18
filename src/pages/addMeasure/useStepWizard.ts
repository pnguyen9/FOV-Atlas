/**
 * The steps of the measure form: the one shown, the furthest the draft reaches, and the moves
 * between them. Each move applies the changes `draftOnLeaving` makes on the way.
 */

import { computed, ref, toValue, type ComputedRef, type MaybeRefOrGetter, type Ref } from 'vue'
import { draftOnLeaving, furthestStep, stepReady, steps, type MeasureDraft, type StepIndex } from '../../lib/measureDraft.ts'

export interface StepWizard {
    readonly current: Readonly<Ref<StepIndex>>
    /** The place of the step shown among the steps listed. */
    readonly position: ComputedRef<number>
    readonly furthest: ComputedRef<StepIndex>
    readonly currentReady: ComputedRef<boolean>
    /** The steps listed just before and after the one shown, when there are. */
    readonly previous: ComputedRef<StepIndex | undefined>
    readonly next: ComputedRef<StepIndex | undefined>
    /** Shows `step` when the draft reaches it, and tells whether it did. */
    readonly goTo: (step: StepIndex | undefined) => boolean
}

/** `stepIndices` lists the steps shown, in order: all of them to add a measure, fewer to finish one whose tool and values are known. */
export function useStepWizard(draft: MeasureDraft, stepIndices: MaybeRefOrGetter<readonly StepIndex[]>): StepWizard {
    const furthest = computed(() => furthestStep(draft))
    const listed = toValue(stepIndices)
    // The furthest step the draft reaches: the first for an empty form, the review for a saved measure that answers everything.
    const current = ref<StepIndex>([...listed].reverse().find((step) => step <= furthest.value) ?? listed[0] ?? steps.tool)
    const position = computed(() => toValue(stepIndices).indexOf(current.value))

    function goTo(step: StepIndex | undefined): boolean {
        if (step === undefined || step > furthest.value) return false

        Object.assign(draft, draftOnLeaving(draft, current.value, step))
        current.value = step
        return true
    }

    return {
        current,
        position,
        furthest,
        currentReady: computed(() => stepReady(draft, current.value)),
        previous: computed(() => toValue(stepIndices)[position.value - 1]),
        next: computed(() => toValue(stepIndices)[position.value + 1]),
        goTo,
    }
}
