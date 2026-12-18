import { describe, expect, it } from 'vitest'
import { importsOf, sourceFiles } from './sourceImports'

/**
 * Modules import each other in one direction only. A cycle, even of types alone, means two
 * modules share a concept that belongs in a third one both can import.
 */

/** Every cycle found by a depth-first walk, each as the chain of files that closes it. */
function cyclesIn(graph: ReadonlyMap<string, readonly string[]>): string[][] {
    const finished = new Set<string>()
    const cycles: string[][] = []
    const walk = (file: string, chain: string[]): void => {
        for (const imported of graph.get(file) ?? []) {
            const loopStart = chain.indexOf(imported)

            if (loopStart >= 0) cycles.push([...chain.slice(loopStart), imported])
            else if (!finished.has(imported)) walk(imported, [...chain, imported])
        }
        finished.add(file)
    }

    for (const file of graph.keys()) if (!finished.has(file)) walk(file, [file])
    return cycles
}

describe('import graph', () => {
    it('has no cycles in src', () => {
        const graph = new Map(sourceFiles('src').map((file) => [file, importsOf(file)]))

        expect(cyclesIn(graph).map((chain) => chain.join(' -> '))).toEqual([])
    })

    it('finds a cycle when there is one', () => {
        const graph = new Map([
            ['first.ts', ['second.ts']],
            ['second.ts', ['third.ts']],
            ['third.ts', ['first.ts']],
        ])

        expect(cyclesIn(graph)).toEqual([['first.ts', 'second.ts', 'third.ts', 'first.ts']])
    })
})
