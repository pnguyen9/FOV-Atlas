import { describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { encodeMeasureParameter, encodeMeasureText, maximumMeasureTextLength } from '../../src/lib/measureFile'
import type { KeptSubmission } from '../../src/lib/submission'
import { useSavedMeasure, type PickedFile } from '../../src/pages/addMeasure/useSavedMeasure'
import { atlasSubmission, testHmdSubmission } from './fixtures'
import { freshVisitState, runInVisit } from './visitState'

function savedMeasureOf(fromLink: string | null = null) {
    const link = ref(fromLink)
    const opened = ref<KeptSubmission | null>(null)
    const onOpen = vi.fn<(saved: KeptSubmission) => void>()
    const saved = runInVisit(freshVisitState(), () => useSavedMeasure({ fromLink: () => link.value, opened: () => opened.value, onOpen })).result

    return { saved, link, opened, onOpen }
}

const fileOf = (text: string, size = text.length): PickedFile => ({ size, text: () => Promise.resolve(text) })

describe('useSavedMeasure', () => {
    it('opens the measure of the address once, though the page comes back to the same link', async () => {
        const measure = encodeMeasureParameter(atlasSubmission)
        const { link, onOpen } = savedMeasureOf(measure)

        expect(onOpen).toHaveBeenCalledWith(atlasSubmission)
        link.value = null
        await nextTick()
        link.value = measure
        await nextTick()
        expect(onOpen).toHaveBeenCalledTimes(1)
    })

    it('says why a link can’t be opened', () => {
        const { saved, onOpen } = savedMeasureOf('abc+')

        expect(saved.problem.value).not.toBeNull()
        expect(onOpen).not.toHaveBeenCalled()
    })

    it('opens pasted text, emptying the box and the problem', () => {
        const { saved, onOpen } = savedMeasureOf()

        expect(saved.canOpenPasted.value).toBe(false)
        saved.pasted.value = 'https://example.org/#submit?other=1'
        saved.openPasted()
        expect(saved.problem.value).toBe('no-measure-in-link')
        saved.pasted.value = encodeMeasureText(testHmdSubmission)
        expect(saved.canOpenPasted.value).toBe(true)
        saved.openPasted()
        expect(onOpen).toHaveBeenCalledWith(testHmdSubmission)
        expect([saved.pasted.value, saved.problem.value]).toEqual(['', null])
    })

    it('reads a picked file, refusing one far too large or unreadable', async () => {
        const { saved, onOpen } = savedMeasureOf()

        await saved.openFile(undefined)
        expect(saved.problem.value).toBeNull()
        const tooLarge = { size: maximumMeasureTextLength + 1, text: vi.fn<() => Promise<string>>() }

        await saved.openFile(tooLarge)
        expect(saved.problem.value).toBe('file-too-large')
        expect(tooLarge.text).not.toHaveBeenCalled()
        await saved.openFile({ size: 2, text: () => Promise.reject(new Error('gone')) })
        expect(saved.problem.value).toBe('file-unreadable')
        await saved.openFile(fileOf(encodeMeasureText(atlasSubmission)))
        expect(saved.problem.value).toBeNull()
        expect(onOpen).toHaveBeenCalledWith(atlasSubmission)
    })

    it('names the measure open: its tool, and its headset when it has one', () => {
        const { saved, opened } = savedMeasureOf()

        expect(saved.openedText.value).toBe('')
        opened.value = atlasSubmission
        expect(saved.openedText.value).toContain('FOV Atlas on the Bigscreen Beyond 2.')
        opened.value = { ...testHmdSubmission, headset: '' }
        expect(saved.openedText.value).toContain('TestHMD.')
        expect(saved.openedText.value).not.toContain(' on the ')
    })
})
