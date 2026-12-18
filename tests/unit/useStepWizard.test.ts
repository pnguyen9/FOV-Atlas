import { describe, expect, it } from 'vitest'
import { reactive } from 'vue'
import { allSteps, emptyDraft, finishSteps, steps, type MeasureDraft, type StepIndex } from '../../src/lib/measureDraft'
import { useStepWizard } from '../../src/pages/addMeasure/useStepWizard'
import { encodeVrhpPayload, testHmdSubmission } from './fixtures'
import { freshVisitState, runInVisit } from './visitState'

const vrhpLink = `https://vrheadsetpicker.com/measure-your-fov/results?results=${encodeVrhpPayload()}`

function wizardOf(changes: Partial<MeasureDraft>, stepIndices: readonly StepIndex[] = allSteps) {
    const draft = reactive({ ...emptyDraft(), ...changes })

    return { draft, wizard: runInVisit(freshVisitState(), () => useStepWizard(draft, () => stepIndices)).result }
}

describe('useStepWizard', () => {
    it('starts an empty form on its first step, with no way back and Next waiting for an answer', () => {
        const { wizard } = wizardOf({})

        expect([wizard.current.value, wizard.position.value, wizard.furthest.value]).toEqual([steps.tool, 0, steps.tool])
        expect([wizard.previous.value, wizard.next.value, wizard.currentReady.value]).toEqual([undefined, steps.values, false])
    })

    it('starts on the furthest step the draft reaches among the steps listed', () => {
        const { wizard } = wizardOf({ tool: 'testhmd', testHmdHorizontal: '100', testHmdVertical: '90' }, finishSteps)

        expect([wizard.current.value, wizard.position.value, wizard.previous.value]).toEqual([steps.headset, 0, undefined])
    })

    it('starts on the first step listed when the draft reaches none of them', () => {
        expect(wizardOf({}, finishSteps).wizard.current.value).toBe(steps.headset)
    })

    it('goes back, and jumps only to steps already reachable', () => {
        const { draft, wizard } = wizardOf({ tool: 'testhmd' })

        expect(wizard.goTo(steps.values)).toBe(true)
        expect(wizard.goTo(steps.setup)).toBe(false)
        expect(wizard.goTo(undefined)).toBe(false)
        expect(wizard.current.value).toBe(steps.values)
        Object.assign(draft, { testHmdHorizontal: '100', testHmdVertical: '90' })
        expect(wizard.currentReady.value).toBe(true)
        expect(wizard.goTo(wizard.previous.value)).toBe(true)
        expect(wizard.current.value).toBe(steps.tool)
    })

    it('ends on the review, with no step after it', () => {
        const answered: Partial<MeasureDraft> = { headset: 'htc-vive', eyeDepth: 'deep-set', noseBridge: 'high', gaze: 'free' }
        const { wizard } = wizardOf({ saved: testHmdSubmission, tool: 'testhmd', ...answered }, finishSteps)

        expect([wizard.current.value, wizard.next.value]).toEqual([steps.review, undefined])
    })

    it('preselects the VR Headset Picker link’s headset on leaving the values step only', () => {
        const { draft, wizard } = wizardOf({ tool: 'vrhp', vrhpLink })

        wizard.goTo(steps.values)
        wizard.goTo(steps.tool)
        expect(draft.headset).toBe('')
        wizard.goTo(steps.values)
        wizard.goTo(steps.headset)
        expect([draft.brand, draft.headset, draft.prefilledFrom]).toEqual(['Bigscreen', 'bigscreen-beyond-2', encodeVrhpPayload()])
    })
})
