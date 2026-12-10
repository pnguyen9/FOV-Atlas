// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { browserStorage } from '../../src/platform/browserStorage'

afterEach(() => {
    vi.restoreAllMocks()
})

describe('browserStorage', () => {
    it("is the browser's local storage", () => {
        expect(browserStorage()).toBe(window.localStorage)
    })

    it('finds no storage when the browser refuses access to it', () => {
        vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
            throw new Error('SecurityError')
        })
        expect(browserStorage()).toBeNull()
    })
})
