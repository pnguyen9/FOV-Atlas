import { messages as sharedMessages, pageSectionLoaders } from '../../src/i18n/generated/en'
import { createPageMessages } from '../../src/i18n/pageMessages'
import { pageSections, type PageWithSections } from '../../src/i18n/pageSections'

/** The English messages with every page section loaded, as a visit sees them once it has opened every page. */
export const pageMessages = createPageMessages(sharedMessages, pageSectionLoaders)

await Promise.all(Object.keys(pageSections).map((page) => pageMessages.loadFor(page as PageWithSections)))

export const messages = pageMessages.messages
