import { describe, expect, it } from 'vitest'
import { allSteps, finishSteps } from '../../src/lib/measureDraft'
import { useAddMeasureFlow } from '../../src/pages/addMeasure/useAddMeasureFlow'
import { atlasSubmission } from './fixtures'
import { freshVisitState, runInVisit } from './visitState'

describe('useAddMeasureFlow', () => {
    it('lists every step for a new measure, and only the steps a saved one leaves to check', () => {
        const flow = runInVisit(freshVisitState(), useAddMeasureFlow).result

        expect(flow.stepIndices.value).toEqual(allSteps)
        flow.openSaved(atlasSubmission)
        expect(flow.stepIndices.value).toEqual(finishSteps)
        expect([flow.draft.tool, flow.draft.headset]).toEqual(['atlas', 'bigscreen-beyond-2'])
    })

    it('starts the steps afresh each time the form is emptied or a saved measure opens', () => {
        const flow = runInVisit(freshVisitState(), useAddMeasureFlow).result

        flow.draft.tool = 'testhmd'
        flow.openSaved(atlasSubmission)
        expect(flow.wizardKey.value).toBe(1)
        flow.startOver()
        expect(flow.wizardKey.value).toBe(2)
        expect([flow.draft.tool, flow.draft.saved]).toEqual([null, null])
    })
})
