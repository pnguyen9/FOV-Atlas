/**
 * Which rows of a contributor's tables show their details, by issue. A mouse or pen pointing at a
 * row's details button shows them while it stays there; a click, tap or key press on the button
 * keeps them open until the button is pressed again or Escape closes them. A touch pointer only
 * presses, since it leaves as soon as the finger lifts.
 */

import { shallowRef } from 'vue'

export interface RowDetails {
    readonly isOpen: (issue: number) => boolean
    /** Keeps the row's details open, or closes them when they already stay open. */
    readonly toggle: (issue: number) => void
    /** A pointer of `pointerType` came over the row's details button. */
    readonly pointAt: (issue: number, pointerType: string) => void
    /** A pointer of `pointerType` left the row's details button. */
    readonly leave: (issue: number, pointerType: string) => void
    readonly close: (issue: number) => void
}

const hovers = (pointerType: string): boolean => pointerType !== 'touch'

export function createRowDetails(): RowDetails {
    const kept = shallowRef<ReadonlySet<number>>(new Set())
    const pointed = shallowRef<number | null>(null)

    const withKept = (issue: number, keep: boolean): void => {
        const next = new Set(kept.value)

        if (keep) next.add(issue)
        else next.delete(issue)
        kept.value = next
    }

    function close(issue: number): void {
        withKept(issue, false)

        if (pointed.value === issue) pointed.value = null
    }

    return {
        isOpen: (issue) => kept.value.has(issue) || pointed.value === issue,
        toggle: (issue) => {
            if (kept.value.has(issue)) close(issue)
            else withKept(issue, true)
        },
        pointAt: (issue, pointerType) => {
            if (hovers(pointerType)) pointed.value = issue
        },
        leave: (issue, pointerType) => {
            if (hovers(pointerType) && pointed.value === issue) pointed.value = null
        },
        close,
    }
}
