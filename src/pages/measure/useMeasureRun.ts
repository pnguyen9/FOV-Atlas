/**
 * The Measure page's run: whether this browser reaches a headset, the measure from Start to its
 * outcome, and the draft of the measure to finish afterwards. It hands the page codes and numbers,
 * which the page words.
 */

import { computed, onScopeDispose, provide, reactive, ref, watch, type ComputedRef, type Ref } from 'vue'
import { headsetLines } from '../../i18n/sentences.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { rememberAnswerMode, rememberedAnswerMode } from '../../lib/answerModeMemory.ts'
import type { AnswerMode } from '../../lib/answerTargets.ts'
import { emptyDraft, finishDraft, keptFinishedMeasure, type MeasureDraft } from '../../lib/measureDraft.ts'
import { directionsOf, estimatedMinutes, type AtlasMeasure, type DirectionChoice, type EyeDirection } from '../../lib/measureSession.ts'
import type { MeasureUpdate } from '../../lib/measureProgress.ts'
import type { CornerMask, Eye, KeptSubmission } from '../../lib/submission.ts'
import {
    measureAvailability,
    runMeasure,
    type Availability,
    type MeasureFailure,
    type MeasureHandle,
    type MeasureOutcome,
} from '../../lib/webxrMeasure.ts'
import { useMeasureBrowser } from '../../state/measureBrowser.ts'
import { draftKey } from '../addMeasure/draftContext.ts'

export type MeasurePhase =
    | { readonly kind: 'ready' }
    | { readonly kind: 'measuring'; readonly update: MeasureUpdate | null }
    | { readonly kind: 'stopped' }
    | { readonly kind: 'failed'; readonly reason: MeasureFailure }
    | { readonly kind: 'finishing'; readonly measure: AtlasMeasure }

/** What the status line says while measuring. */
export type MeasureProgress =
    | { readonly kind: 'waiting' }
    | { readonly kind: 'ready'; readonly mode: AnswerMode }
    | { readonly kind: 'asking'; readonly done: number; readonly total: number; readonly eye: Eye | null }

export interface DirectionChoiceOption {
    readonly value: DirectionChoice
    readonly directionsPerEye: number
    readonly minutes: number
}

/** How far the headset draws for one eye, from straight ahead, toward the ear and the nose. */
export interface RenderedRow {
    readonly eye: Eye
    readonly ear: number
    readonly nose: number
    readonly up: number
    readonly down: number
}

export interface MeasureRun {
    readonly availability: Readonly<Ref<Availability | 'checking'>>
    readonly phase: Readonly<Ref<MeasurePhase>>
    readonly choice: Ref<DirectionChoice>
    /** Remembered in this browser whenever it changes, from the page or from inside the headset. */
    readonly mode: Ref<AnswerMode>
    /** The measure being finished, also provided to the finishing steps. */
    readonly draft: MeasureDraft
    /** The finished measure as it can be kept right away, or null before there is one. */
    readonly keptNow: ComputedRef<KeptSubmission | null>
    readonly progress: ComputedRef<MeasureProgress>
    readonly noPressArrived: ComputedRef<boolean>
    readonly choiceOptions: ComputedRef<readonly DirectionChoiceOption[]>
    readonly renderedRows: ComputedRef<readonly RenderedRow[]>
    /** Whether the browser reported dark corners on the finished measure's pictures. */
    readonly cornerMask: ComputedRef<CornerMask>
    readonly leftOut: ComputedRef<readonly EyeDirection[]>
    readonly start: () => Promise<void>
    readonly stop: () => void
    /** Drops the finished measure and goes back to the start. */
    readonly discard: () => void
}

export interface MeasureRunOptions {
    /** The canvas the headset's WebGL context is made on, once the page has rendered it. */
    readonly canvas: () => HTMLCanvasElement | null
}

/** About how long one answer takes, in seconds: a head hold takes longer than a trigger pull. */
const secondsPerAnswer: Readonly<Record<AnswerMode, number>> = { head: 3, controller: 2.5 }
const directionChoices: readonly DirectionChoice[] = ['principal', 'all']

/** Call from the page's setup: the run stops its headset session when the page goes away. */
export function useMeasureRun({ canvas }: MeasureRunOptions): MeasureRun {
    const browser = useMeasureBrowser()
    const headsetText = headsetLines(useMessages().headset)
    const availability = ref<Availability | 'checking'>('checking')
    const phase = ref<MeasurePhase>({ kind: 'ready' })
    const choice = ref<DirectionChoice>('principal')
    const storage = browser.answerModeStorage()
    const mode = ref<AnswerMode>(rememberedAnswerMode(storage))

    watch(mode, (chosen) => {
        rememberAnswerMode(storage, chosen)
    })
    let handle: MeasureHandle | null = null
    let disposed = false
    // Read through a call: TypeScript doesn't see the page going away during an await.
    const isDisposed = (): boolean => disposed

    const draft = reactive(emptyDraft())

    provide(draftKey, draft)
    const keptNow = computed(() => keptFinishedMeasure(draft))

    void browser
        .xr()
        .then(measureAvailability)
        .then((found) => {
            availability.value = found
        })
    onScopeDispose(() => {
        disposed = true
        handle?.stop()
    })

    function onFinished(outcome: MeasureOutcome): void {
        handle = null

        if (outcome.kind === 'measured') {
            Object.assign(draft, finishDraft(outcome.measure))
            phase.value = { kind: 'finishing', measure: outcome.measure }
        } else {
            phase.value = outcome
        }
    }

    async function start(): Promise<void> {
        const drawingCanvas = canvas()

        // Measuring from the first moment, so the Start button is gone while the drawing code loads.
        phase.value = { kind: 'measuring', update: null }
        const environment = drawingCanvas === null ? null : await browser.environmentOn(drawingCanvas)

        if (isDisposed()) return

        if (environment === null) {
            phase.value = { kind: 'failed', reason: 'renderer-unavailable' }
            return
        }
        handle = await runMeasure(
            environment,
            { choice: choice.value, mode: mode.value, text: headsetText },
            {
                progress: (update) => {
                    if (phase.value.kind !== 'measuring') return
                    phase.value = { kind: 'measuring', update }
                    // Switching to head pointing from inside the headset is remembered like a choice made on the page.
                    mode.value = update.mode
                },
                finished: onFinished,
            },
        )

        // The session can open after the page has gone away; nobody would see it, so it ends at once.
        if (isDisposed()) handle?.stop()
    }

    function stop(): void {
        handle?.stop()
    }

    function discard(): void {
        Object.assign(draft, emptyDraft())
        phase.value = { kind: 'ready' }
    }

    const update = computed(() => (phase.value.kind === 'measuring' ? phase.value.update : null))

    const progress = computed<MeasureProgress>(() => {
        if (update.value === null) return { kind: 'waiting' }
        const { stage, mode: inUse, done, total, eye } = update.value

        return stage === 'ready' ? { kind: 'ready', mode: inUse } : { kind: 'asking', done, total, eye }
    })

    const choiceOptions = computed(() =>
        directionChoices.map((value) => ({
            value,
            directionsPerEye: directionsOf(value).length,
            minutes: estimatedMinutes(value, secondsPerAnswer[mode.value]),
        })),)

    const finished = computed(() => (phase.value.kind === 'finishing' ? phase.value.measure : null))

    const renderedRows = computed((): readonly RenderedRow[] => {
        const ceiling = finished.value?.ceiling

        if (ceiling?.source !== 'measured') return []
        return [
            { eye: 'left', ear: ceiling.left.left, nose: ceiling.left.right, up: ceiling.left.up, down: ceiling.left.down },
            { eye: 'right', ear: ceiling.right.right, nose: ceiling.right.left, up: ceiling.right.up, down: ceiling.right.down },
        ]
    })

    return {
        availability,
        phase,
        choice,
        mode,
        draft,
        keptNow,
        progress,
        noPressArrived: computed(() => update.value?.noPressArrived === true),
        choiceOptions,
        renderedRows,
        cornerMask: computed(() => finished.value?.cornerMask ?? 'unknown'),
        leftOut: computed(() => finished.value?.unsettled ?? []),
        start,
        stop,
        discard,
    }
}
