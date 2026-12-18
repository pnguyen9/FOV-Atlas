/**
 * The message sections each page loads when it first opens, so the home page doesn't download the
 * words of pages the visitor never opens. A section listed here is compiled into its own module
 * (`npm run messages`); every other section loads with the site. Only sections large enough to be
 * worth a request of their own are listed. A page lists every listed section its own code reads,
 * and code that loads with the site reads none: `tests/unit/pageSections.test.ts` walks the imports
 * to check both.
 */

import type { Route } from '../lib/hashRoute.ts'
import type { Messages, PageSection } from './generated/messageTypes.ts'

export const pageSections = {
    measure: ['measure', 'addMeasure'],
    submit: ['addMeasure'],
    compare: ['compare', 'radar', 'measureList'],
    headset: ['compare', 'radar', 'measureList', 'headsetPage', 'renderedAverage'],
    contributor: ['measureList', 'addMeasure'],
    method: ['howItWorks'],
    tools: ['howToolsMeasure'],
} as const satisfies Partial<Record<Route['page'], readonly (keyof Messages)[]>>

/** A page that loads message sections of its own. */
export type PageWithSections = keyof typeof pageSections

/** Every section some page loads, each once. */
export const sectionsLoadedByPages: readonly string[] = [...new Set(Object.values(pageSections).flat())]

/** The sections `page` loads. */
export const sectionsOf = (page: PageWithSections): readonly PageSection[] => new Map(Object.entries(pageSections)).get(page) ?? []
