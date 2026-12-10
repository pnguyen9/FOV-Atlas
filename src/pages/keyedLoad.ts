/**
 * The guard the pages share when they load what the visitor asks for: only the answer to the
 * latest request reaches the page, and none once the page has gone.
 */

import { onScopeDispose, watch } from 'vue'

export interface KeyedLoadOptions<Key, Answer> {
    /** What is wanted now, null for nothing; each change of its result starts a load. */
    readonly key: () => Key | null
    readonly load: (key: Key) => Promise<Answer>
    /** Called on each change of the key, null included, before its load starts. */
    readonly onWanted?: () => void
    /** Called with the answer to the latest key only, compared by identity, and never once the scope has ended. */
    readonly onLoaded: (answer: Answer, key: Key) => void | Promise<void>
}

/** Loads for each key the page asks for, dropping the answers to keys it has since left. */
export function useKeyedLoad<Key, Answer>({ key, load, onWanted, onLoaded }: KeyedLoadOptions<Key, Answer>): void {
    let wanted: Key | null = null
    let disposed = false

    onScopeDispose(() => {
        disposed = true
    })

    watch(
        key,
        async (requested) => {
            wanted = requested
            onWanted?.()

            if (requested === null) return
            const answer = await load(requested)

            if (!disposed && wanted === requested) await onLoaded(answer, requested)
        },
        { immediate: true },
    )
}
