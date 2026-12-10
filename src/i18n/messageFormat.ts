/**
 * The choices the compiled messages (`generated/`) make while wording a sentence: a select's case
 * by its value, and a plural's case by exact number first, then by the language's plural category.
 * Each branch arrives already worded, keyed as the message file writes it.
 */

type Branches = readonly (readonly [key: string, words: string])[]

export function select(value: string, branches: Branches, other: string): string {
    return branches.find(([key]) => key === value)?.[1] ?? other
}

export function plural(rules: Intl.PluralRules, value: number, branches: Branches, other: string): string {
    const exact = `=${String(value)}`
    const category = rules.select(value)

    return (branches.find(([key]) => key === exact) ?? branches.find(([key]) => key === category))?.[1] ?? other
}
