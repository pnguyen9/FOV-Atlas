import { describe, expect, it } from 'vitest'
import { answerModeKey, rememberAnswerMode, rememberedAnswerMode, type AnswerModeStorage } from '../../src/lib/answerModeMemory'

/** A storage kept in memory, holding `entries` to start with. */
function memoryStorage(entries: Record<string, string> = {}): AnswerModeStorage & { readonly entries: Map<string, string> } {
    const stored = new Map(Object.entries(entries))

    return {
        entries: stored,
        getItem: (key) => stored.get(key) ?? null,
        setItem: (key, value) => {
            stored.set(key, value)
        },
    }
}

const refusing = {
    getItem: () => {
        throw new Error('SecurityError')
    },
    setItem: () => {
        throw new Error('QuotaExceededError')
    },
}

describe('answer mode memory', () => {
    it('remembers the mode chosen in this browser', () => {
        const storage = memoryStorage()

        expect(rememberedAnswerMode(storage)).toBe('head')
        rememberAnswerMode(storage, 'controller')
        expect(storage.entries.get(answerModeKey)).toBe('controller')
        expect(rememberedAnswerMode(storage)).toBe('controller')
    })

    it.each(['telepathy', 'keyboard'])('starts with the head when the stored value %s is no mode offered', (stored) => {
        expect(rememberedAnswerMode(memoryStorage({ [answerModeKey]: stored }))).toBe('head')
    })

    it('works without storage, or with storage that refuses', () => {
        expect(rememberedAnswerMode(null)).toBe('head')
        expect(() => {
            rememberAnswerMode(null, 'controller')
        }).not.toThrow()
        expect(rememberedAnswerMode(refusing)).toBe('head')
        expect(() => {
            rememberAnswerMode(refusing, 'controller')
        }).not.toThrow()
    })
})
