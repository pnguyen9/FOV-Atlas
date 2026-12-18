import { describe, expect, it } from 'vitest'
import { messages } from '../../src/i18n/generated/en'
import { createAccountWords } from '../../src/pages/externalSites'

describe('createAccountWords', () => {
    it.each([
        ['the Measure page', messages.measure.finish.createAccount, messages.measure.finish.createAccountLink],
        ['the Add a measure page', messages.addMeasure.page.createAccount, messages.addMeasure.page.createAccountLink],
    ])('links GitHub’s sign-up in a new tab on %s', (_page, message, linkWords) => {
        const [run] = createAccountWords(message, linkWords).runs

        expect(run?.value).toBe(linkWords)
        expect(run?.look).toEqual({ link: { href: 'https://github.com/signup', newTab: true } })
    })
})
