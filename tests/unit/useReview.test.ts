import { describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { emptyDraft, type MeasureDraft } from '../../src/lib/measureDraft'
import { wimfovResultLink } from '../../src/lib/wimfov'
import { startOverKey } from '../../src/pages/addMeasure/draftContext'
import { useReview } from '../../src/pages/addMeasure/useReview'
import { wimfovResultId } from './fixtures'
import { freshVisitState, runInVisit, type VisitState } from './visitState'

const listed: Partial<MeasureDraft> = {
    tool: 'testhmd',
    testHmdHorizontal: '100',
    testHmdVertical: '90',
    brand: 'Bigscreen',
    headset: 'bigscreen-beyond-2',
    eyeDepth: 'deep-set',
    noseBridge: 'high',
    gaze: 'fixed',
}

function reviewOf(changes: Partial<MeasureDraft>, visit: VisitState = freshVisitState()) {
    const draft = reactive({ ...emptyDraft(), ...changes })

    return runInVisit(visit, () => useReview(draft)).result
}

describe('useReview', () => {
    it('opens the prefilled issue of a complete form', () => {
        const review = reviewOf(listed)

        expect(review.issue.value.ok).toBe(true)
        expect(review.issueProblem.value).toBe('')
        expect(review.issueBody.value).toContain('### Measuring tool')
        expect(review.summary.value.length).toBeGreaterThan(0)
    })

    it('says why an incomplete form opens no issue', () => {
        const review = reviewOf({ tool: null })

        expect(review.issueProblem.value).toContain('isn\'t finished')
        expect(review.issueBody.value).toBe('')
        expect(review.kept.value.ok).toBe(false)
    })

    it('says WIMFOV values are read later from a WIMFOV link', () => {
        const review = reviewOf({ ...listed, tool: 'wimfov', wimfovLink: wimfovResultLink(wimfovResultId) })

        expect(review.publishIntro.value).toContain('read from the WIMFOV link')
        expect(reviewOf(listed).publishIntro.value).not.toContain('read from the WIMFOV link')
    })

    it('adds the measure for this tab only, then picks it in Compare', () => {
        const visit = freshVisitState()
        const review = reviewOf(listed, visit)

        review.showAdded()
        expect(visit.compareState.picks).toEqual([])
        review.compareOnly()
        expect(review.added.value).not.toBeNull()
        expect(visit.localMeasures.localEntriesOf('testhmd', 'bigscreen-beyond-2')).toHaveLength(1)
        review.showAdded()
        expect(visit.compareState.tool).toBe('testhmd')
        expect(visit.compareState.picks.map((pick) => pick.key)).toEqual(['bigscreen-beyond-2'])
    })

    it('adds nothing from an incomplete form', () => {
        const visit = freshVisitState()
        const review = reviewOf({ tool: null }, visit)

        review.compareOnly()
        expect(review.added.value).toBeNull()
    })

    it('needs a headset from the list to compare', () => {
        expect(reviewOf(listed).listedHeadset.value).toBe(true)
        expect(reviewOf({ ...listed, brand: 'other', headset: 'other', otherHeadsetName: 'Boba 3' }).listedHeadset.value).toBe(false)
    })

    it('starts over only where the page offers it', () => {
        const startOver = vi.fn<() => void>()
        const visit = freshVisitState()

        expect(reviewOf(listed, visit).startOver).toBeNull()
        expect(reviewOf(listed, { ...visit, provide: { ...visit.provide, [startOverKey as symbol]: startOver } }).startOver).toBe(startOver)
    })
})
