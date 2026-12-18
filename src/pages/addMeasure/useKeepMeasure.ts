/** The ways to keep a measure without publishing it: a link, its text, or a .json file (see `measureFile.ts`). */

import { computed, onScopeDispose, ref, toValue, watch, type ComputedRef, type MaybeRefOrGetter, type Ref } from 'vue'
import { encodeMeasureText, measureLink } from '../../lib/measureFile.ts'
import type { KeptSubmission } from '../../lib/submission.ts'
import { usePageBrowser } from '../../state/pageBrowser.ts'

export type CopyWhat = 'link' | 'text'

/** The clipboard can be refused (an insecure page, a denied permission): the text is then shown to copy by hand. */
export type CopyState = { readonly kind: 'idle' } | { readonly kind: 'copied'; readonly what: CopyWhat } | { readonly kind: 'manual'; readonly text: string }

export interface KeepMeasure {
    /** The address of the file behind "Save as a file", replaced whenever the measure changes. */
    readonly fileUrl: Readonly<Ref<string>>
    readonly fileName: ComputedRef<string>
    readonly copyState: Readonly<Ref<CopyState>>
    readonly copy: (what: CopyWhat) => Promise<void>
}

export function useKeepMeasure(submission: MaybeRefOrGetter<KeptSubmission>): KeepMeasure {
    const browser = usePageBrowser()
    const keptText = computed(() => encodeMeasureText(toValue(submission)))
    const keptLink = computed(() => measureLink(toValue(submission), browser.pageUrl()))
    const fileUrl = ref('')
    const copyState = ref<CopyState>({ kind: 'idle' })

    function releaseFile(): void {
        if (fileUrl.value !== '') browser.releaseFileUrl(fileUrl.value)
        fileUrl.value = ''
    }

    watch(
        keptText,
        (text) => {
            releaseFile()
            fileUrl.value = browser.fileUrlOf(text, 'application/json')
        },
        { immediate: true },
    )
    onScopeDispose(releaseFile)

    async function copy(what: CopyWhat): Promise<void> {
        const text = what === 'link' ? keptLink.value : keptText.value

        try {
            await browser.copyText(text)
            copyState.value = { kind: 'copied', what }
        } catch {
            copyState.value = { kind: 'manual', text }
        }
    }

    return {
        fileUrl,
        fileName: computed(() => {
            const { headset, tool } = toValue(submission)

            return `fov-atlas-${headset === '' ? 'measure' : headset}-${tool}.json`
        }),
        copyState,
        copy,
    }
}
