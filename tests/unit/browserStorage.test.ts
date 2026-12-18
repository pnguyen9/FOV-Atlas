import { describe, expect, it } from 'vitest'
import { browserStorage, type StorageWindow } from '../../src/platform/browserStorage'

describe('browserStorage', () => {
    it("is the window's local storage", () => {
        const localStorage = {} as Storage

        expect(browserStorage({ localStorage })).toBe(localStorage)
    })

    it('finds no storage when the browser refuses access to it', () => {
        const refusing: StorageWindow = {
            get localStorage(): Storage {
                throw new Error('SecurityError')
            },
        }

        expect(browserStorage(refusing)).toBeNull()
    })
})
