/**
 * Opens a measure saved from FOV Atlas (see `measureFile.ts`): from its link, which may have
 * opened the page, its pasted text, or its .json file, and names the one open in the form.
 */

import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'
import { useMessages } from '../../i18n/useMessages.ts'
import { headsetName } from '../../lib/headsets.ts'
import { maximumMeasureTextLength, parseMeasureInput, parseMeasureParameter, type MeasureFileResult } from '../../lib/measureFile.ts'
import { toolNameOf, type KeptSubmission } from '../../lib/submission.ts'
import type { SavedMeasureError } from './savedMeasureWords.ts'

/** A file picked to open: its size, and its text once read, which can fail. */
export interface PickedFile {
    readonly size: number
    readonly text: () => Promise<string>
}

export interface SavedMeasureSources {
    /** The `measure` value of the address, when the page was opened from a saved measure's link. */
    readonly fromLink: () => string | null
    /** The saved measure open in the form, if any. */
    readonly opened: () => KeptSubmission | null
    /** Called with each saved measure read without a problem. */
    readonly onOpen: (saved: KeptSubmission) => void
}

export interface SavedMeasure {
    readonly pasted: Ref<string>
    readonly canOpenPasted: ComputedRef<boolean>
    readonly problem: Readonly<Ref<SavedMeasureError | null>>
    /** Names the measure open in the form: its tool, and its headset when it has one. */
    readonly openedText: ComputedRef<string>
    readonly openPasted: () => void
    /** Reads `file`, none when the picker was closed without one. */
    readonly openFile: (file: PickedFile | undefined) => Promise<void>
}

export function useSavedMeasure({ fromLink, opened, onOpen }: SavedMeasureSources): SavedMeasure {
    const words = useMessages().addMeasure.saved
    const pasted = ref('')
    const problem = ref<SavedMeasureError | null>(null)

    function open(result: MeasureFileResult): void {
        if (result.ok) {
            problem.value = null
            pasted.value = ''
            onOpen(result.submission)
        } else {
            problem.value = result.error
        }
    }

    // The link last opened, so coming back to the page keeps the form as it was left.
    let openedLink: string | null = null

    watch(
        fromLink,
        (measure) => {
            if (measure === null || measure === openedLink) return
            openedLink = measure
            open(parseMeasureParameter(measure))
        },
        { immediate: true },
    )

    async function openFile(file: PickedFile | undefined): Promise<void> {
        if (file === undefined) return

        // A file of any size can be picked; reading only small ones keeps a huge one from stalling the page.
        if (file.size > maximumMeasureTextLength) {
            problem.value = 'file-too-large'
            return
        }

        try {
            open(parseMeasureInput(await file.text()))
        } catch {
            problem.value = 'file-unreadable'
        }
    }

    const openedText = computed(() => {
        const submission = opened()

        if (submission === null) return ''
        const tool = toolNameOf(submission.tool)

        return submission.headset === '' ? words.opened({ tool }) : words.openedOnHeadset({ tool, headset: headsetName(submission) })
    })

    return {
        pasted,
        canOpenPasted: computed(() => pasted.value.trim() !== ''),
        problem,
        openedText,
        openPasted: () => {
            open(parseMeasureInput(pasted.value))
        },
        openFile,
    }
}
