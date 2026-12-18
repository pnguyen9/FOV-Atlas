import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { parseMeasureInput, parseMeasureText } from '../../src/lib/measureFile'
import type { KeptSubmission } from '../../src/lib/submission'
import { useKeepMeasure } from '../../src/pages/addMeasure/useKeepMeasure'
import { testHmdSubmission } from './fixtures'
import { freshVisitState, providedPageBrowser, runInVisit } from './visitState'

const fileUrlOf = vi.fn<(text: string, mediaType: string) => string>()
const releaseFileUrl = vi.fn<(url: string) => void>()
const copyText = vi.fn<(text: string) => Promise<void>>()

beforeEach(() => {
    let files = 0

    fileUrlOf.mockReset().mockImplementation(() => {
        files += 1
        return `blob:measure-${String(files)}`
    })
    releaseFileUrl.mockReset()
    copyText.mockReset().mockResolvedValue(undefined)
})

function keepOf(submission: KeptSubmission) {
    const kept = ref(submission)
    const visit = freshVisitState()
    const provide = { ...visit.provide, ...providedPageBrowser({ fileUrlOf, releaseFileUrl, copyText }) }
    const { result, scope } = runInVisit({ ...visit, provide }, () => useKeepMeasure(() => kept.value))

    return { keep: result, kept, scope }
}

describe('useKeepMeasure', () => {
    it('serves the measure as a JSON file, named after its headset and tool', () => {
        const { keep } = keepOf(testHmdSubmission)
        const [text, mediaType] = fileUrlOf.mock.calls[0] ?? []

        expect(keep.fileUrl.value).toBe('blob:measure-1')
        expect(mediaType).toBe('application/json')
        expect(parseMeasureText(text ?? '').ok).toBe(true)
        expect(keep.fileName.value).toBe(`fov-atlas-${testHmdSubmission.headset}-testhmd.json`)
    })

    it('names a file without a headset after the measure', () => {
        expect(keepOf({ ...testHmdSubmission, headset: '' }).keep.fileName.value).toBe('fov-atlas-measure-testhmd.json')
    })

    it('replaces the file when the measure changes, and releases it at the end', async () => {
        const { keep, kept, scope } = keepOf(testHmdSubmission)

        kept.value = { ...testHmdSubmission, note: 'Changed' }
        await nextTick()
        expect(releaseFileUrl).toHaveBeenCalledWith('blob:measure-1')
        expect(keep.fileUrl.value).toBe('blob:measure-2')
        scope.stop()
        expect(releaseFileUrl).toHaveBeenLastCalledWith('blob:measure-2')
        expect(keep.fileUrl.value).toBe('')
    })

    it('copies the measure as a link or as text', async () => {
        const { keep } = keepOf(testHmdSubmission)

        expect(keep.copyState.value).toEqual({ kind: 'idle' })
        await keep.copy('link')
        expect(parseMeasureInput(copyText.mock.calls[0]?.[0] ?? '').ok).toBe(true)
        expect(copyText.mock.calls[0]?.[0]).toMatch(/^https:\/\/example\.org\/FOV-Atlas\//u)
        expect(keep.copyState.value).toEqual({ kind: 'copied', what: 'link' })
        await keep.copy('text')
        expect(parseMeasureText(copyText.mock.calls[1]?.[0] ?? '').ok).toBe(true)
        expect(keep.copyState.value).toEqual({ kind: 'copied', what: 'text' })
    })

    it('hands the text over to copy by hand when the clipboard is refused', async () => {
        copyText.mockRejectedValue(new Error('denied'))
        const { keep } = keepOf(testHmdSubmission)

        await keep.copy('text')
        const state = keep.copyState.value

        expect(state.kind === 'manual' && parseMeasureText(state.text).ok).toBe(true)
    })
})
