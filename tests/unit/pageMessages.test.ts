import { describe, expect, it } from 'vitest'
import { messages as sharedMessages, pageSectionLoaders } from '../../src/i18n/generated/en'
import type { PageSectionLoaders } from '../../src/i18n/generated/messageTypes'
import { createPageMessages } from '../../src/i18n/pageMessages'

/** The English loaders, each counting how often it is called. */
function countedLoaders(): { readonly loaders: PageSectionLoaders, readonly calls: Map<string, number> } {
    const calls = new Map<string, number>()
    const loaders = Object.fromEntries(Object.entries(pageSectionLoaders).map(([section, load]) => [section, () => {
        calls.set(section, (calls.get(section) ?? 0) + 1)
        return load()
    }])) as unknown as PageSectionLoaders

    return { loaders, calls }
}

describe('createPageMessages', () => {
    it('gives the shared sections at once and a page section only once a page listing it has loaded it', async () => {
        const { messages, loadFor } = createPageMessages(sharedMessages, pageSectionLoaders)

        expect(messages.navigation.home).toBe('Home')
        expect(() => messages.howToolsMeasure).toThrow('The "howToolsMeasure" messages load with the pages that list them in pageSections')
        await loadFor('tools')
        expect(messages.howToolsMeasure.intro).toBeTypeOf('string')
        expect(() => messages.compare).toThrow('"compare"')
    })

    it('loads each section once, however many pages list it', async () => {
        const { loaders, calls } = countedLoaders()
        const { messages, loadFor } = createPageMessages(sharedMessages, loaders)

        await loadFor('compare')
        await loadFor('headset')
        await loadFor('compare')

        expect(Object.fromEntries(calls)).toEqual({ compare: 1, radar: 1, measureList: 1, headsetPage: 1, renderedAverage: 1 })
        expect(messages.headsetPage).toBe(await pageSectionLoaders.headsetPage())
    })
})
