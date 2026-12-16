import { describe, expect, it } from 'vitest'
import { messages } from '../../src/i18n/generated/en'
import { savedMeasureProblem } from '../../src/pages/addMeasure/savedMeasureWords'

describe('savedMeasureProblem', () => {
    const words = messages.addMeasure.saved

    it('words a problem with a reason of its own', () => {
        expect(savedMeasureProblem(words, 'not-base64url'))
            .toBe("This measure can't be opened. The link is damaged: part of it may be missing. (not-base64url)")
        expect(savedMeasureProblem(words, 'file-unreadable')).toBe("This measure can't be opened. The file couldn’t be read. (file-unreadable)")
    })
    it('words a broken rule of every measure with the shared reason', () => {
        expect(savedMeasureProblem(words, 'angle-out-of-range'))
            .toBe("This measure can't be opened. Some of its values aren't possible in a measure. (angle-out-of-range)")
    })
})
