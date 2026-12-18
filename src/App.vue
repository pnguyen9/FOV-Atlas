<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, useTemplateRef, watch, type Component } from 'vue'
import type { PageWithSections } from './i18n/pageSections.ts'
import { useLoadPageMessages, useMessages } from './i18n/useMessages.ts'
import { navigation, navigationPageOf, pageKeyOf, routeHref } from './lib/hashRoute.ts'
import HomePage from './pages/HomePage.vue'
import NotFoundPage from './pages/NotFoundPage.vue'
import { createCompareState, provideCompareState } from './state/compareState.ts'
import { createContributorState, provideContributorState } from './state/contributorState.ts'
import { createLocalMeasures, provideLocalMeasures } from './state/localMeasures.ts'
import { usePageBrowser } from './state/pageBrowser.ts'
import { hashNavigate, provideNavigate, useHashRoute } from './state/route.ts'

const messages = useMessages()
const loadPageMessages = useLoadPageMessages()

/** A page that loads when first opened, together with its message sections, so the home page doesn't wait for it. */
const loadedWhenOpened = (page: PageWithSections, loadComponent: () => Promise<{ default: Component }>) =>
    defineAsyncComponent(async () => {
        const [module] = await Promise.all([loadComponent(), loadPageMessages(page)])

        return module
    })

const AddMeasurePage = loadedWhenOpened('submit', () => import('./pages/AddMeasurePage.vue'))
const ComparePage = loadedWhenOpened('compare', () => import('./pages/ComparePage.vue'))
const ContributorPage = loadedWhenOpened('contributor', () => import('./pages/ContributorPage.vue'))
const HeadsetPage = loadedWhenOpened('headset', () => import('./pages/HeadsetPage.vue'))
const HowItWorksPage = loadedWhenOpened('method', () => import('./pages/HowItWorksPage.vue'))
const HowToolsMeasurePage = loadedWhenOpened('tools', () => import('./pages/HowToolsMeasurePage.vue'))
const MeasurePage = loadedWhenOpened('measure', () => import('./pages/MeasurePage.vue'))
const pageBrowser = usePageBrowser()
const compareState = createCompareState()

provideCompareState(compareState)
provideLocalMeasures(createLocalMeasures(compareState))
provideContributorState(createContributorState())

const route = useHashRoute(pageBrowser)

provideNavigate(hashNavigate(pageBrowser))
const currentNavigation = computed(() => navigationPageOf(route.value))
const main = useTemplateRef<HTMLElement>('main')

const pages = {
    home: HomePage,
    measure: MeasurePage,
    compare: ComparePage,
    submit: AddMeasurePage,
    method: HowItWorksPage,
    tools: HowToolsMeasurePage,
    headset: HeadsetPage,
    contributor: ContributorPage,
    'not-found': NotFoundPage,
} as const
const page = computed(() => pages[route.value.page])
const pageProps = computed(() => {
    const current = route.value

    if (current.page === 'headset') return { headset: current.headset, measure: current.measure ?? null }

    if (current.page === 'contributor') return { login: current.login }

    if (current.page === 'compare') return { view: current.view }

    if (current.page === 'submit') return { measure: current.measure }
    return current.page === 'method' ? { section: current.section } : {}
})

// A new page starts at its top, with focus on it, as after following a link to another page. A
// change within the page, such as Compare's view, leaves both where the visitor has them.
watch(() => pageKeyOf(route.value), async () => {
    pageBrowser.scrollToTop()
    await nextTick()
    main.value?.focus({ preventScroll: true })
})
</script>

<template>
    <header class="site-header">
        <div class="bar">
            <a
                class="brand"
                :href="routeHref({ page: 'home' })"
            >FOV <span>Atlas</span></a>
            <nav :aria-label="messages.app.mainNavigation">
                <a
                    v-for="entry in navigation"
                    :key="entry.page"
                    :href="routeHref(entry.route)"
                    :class="{ current: entry.page === currentNavigation }"
                    :aria-current="entry.page === currentNavigation ? 'page' : undefined"
                >{{ messages.navigation[entry.page] }}</a>
            </nav>
        </div>
    </header>
    <main
        ref="main"
        tabindex="-1"
    >
        <!-- Kept alive so a half-filled form, or a measure being finished, survives a look at another page. -->
        <KeepAlive :include="['AddMeasurePage', 'MeasurePage']">
            <component
                :is="page"
                v-bind="pageProps"
            />
        </KeepAlive>
    </main>
    <footer class="site-footer">
        <a :href="routeHref({ page: 'method', section: 'credits' })">{{ messages.app.credits }}</a>
    </footer>
</template>

<style src="./styles.css"></style>
