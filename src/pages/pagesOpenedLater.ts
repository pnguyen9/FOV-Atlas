/**
 * The pages that load when first opened, so the home page doesn't wait for them, each with the
 * component it loads. They are the pages that list message sections (src/i18n/pageSections.ts),
 * which the app root loads together with the page.
 */

import type { Component } from 'vue'
import type { PageWithSections } from '../i18n/pageSections.ts'

export const pagesOpenedLater: Readonly<Record<PageWithSections, () => Promise<{ default: Component }>>> = {
    submit: () => import('./AddMeasurePage.vue'),
    compare: () => import('./ComparePage.vue'),
    contributor: () => import('./ContributorPage.vue'),
    headset: () => import('./HeadsetPage.vue'),
    method: () => import('./HowItWorksPage.vue'),
    tools: () => import('./HowToolsMeasurePage.vue'),
    measure: () => import('./MeasurePage.vue'),
}
