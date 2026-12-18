<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, useTemplateRef, watch, type Component } from 'vue'
import type { PageWithSections } from './i18n/pageSections.ts'
import { useLoadPageMessages, useMessages } from './i18n/useMessages.ts'
import { navigation, navigationPageOf, pageKeyOf, routeHref } from './lib/hashRoute.ts'
import HomePage from './pages/HomePage.vue'
import NotFoundPage from './pages/NotFoundPage.vue'
import { pagesOpenedLater } from './pages/pagesOpenedLater.ts'
import { createCompareState, provideCompareState } from './state/compareState.ts'
import { createContributorState, provideContributorState } from './state/contributorState.ts'
import { createLocalMeasures, provideLocalMeasures } from './state/localMeasures.ts'
import { usePageBrowser } from './state/pageBrowser.ts'
import { hashNavigate, provideNavigate, useHashRoute } from './state/route.ts'

const messages = useMessages()
const loadPageMessages = useLoadPageMessages()

/** Each page that loads when first opened, shown once both its component and its message sections have loaded. */
const openedLater = Object.fromEntries(Object.entries(pagesOpenedLater).map(([page, loadComponent]) => [page, defineAsyncComponent(async () => {
    const [module] = await Promise.all([loadComponent(), loadPageMessages(page as PageWithSections)])

    return module
})])) as Record<PageWithSections, Component>
const pageBrowser = usePageBrowser()
const compareState = createCompareState()

provideCompareState(compareState)
provideLocalMeasures(createLocalMeasures(compareState))
provideContributorState(createContributorState())

const route = useHashRoute(pageBrowser)

provideNavigate(hashNavigate(pageBrowser))
const currentNavigation = computed(() => navigationPageOf(route.value))
const main = useTemplateRef<HTMLElement>('main')

const pages = { ...openedLater, home: HomePage, 'not-found': NotFoundPage } as const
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
