/**
 * The page the address bar shows, as reactive state: `parseRoute` reads the hash each time it
 * changes. The app root passes the page browser as the source and provides `navigate` over the
 * same browser; tests pass a fake source and provide a navigate that records where it was sent.
 */

import { onBeforeUnmount, provide, readonly, ref, type InjectionKey, type Ref } from 'vue'
import { injectProvided } from './provided.ts'
import { parseRoute, routeHref, type Route } from '../lib/hashRoute.ts'

/** The address bar's hash: the part after `#`, which names the page open. */
export interface HashSource {
    readonly hash: () => string
    /** Opens the page the hash names, which calls the `onHashChange` listeners. */
    readonly setHash: (hash: string) => void
    /** Calls `listener` each time the hash changes, until the returned function is called. */
    readonly onHashChange: (listener: () => void) => () => void
}

/** The current route, following the address bar until the calling component unmounts. */
export function useHashRoute(source: HashSource): Readonly<Ref<Route>> {
    const route = ref<Route>(parseRoute(source.hash()))
    const stopListening = source.onHashChange(() => {
        route.value = parseRoute(source.hash())
    })

    onBeforeUnmount(stopListening)
    return readonly(route)
}

/** Opens another page from code, as following a link to it would. */
export type Navigate = (route: Route) => void

/** Writes the route into the source's hash, so `useHashRoute` over the same source follows it. */
export function hashNavigate(source: HashSource): Navigate {
    return (route) => {
        source.setHash(routeHref(route))
    }
}

export const navigateKey: InjectionKey<Navigate> = Symbol('navigate')

export function provideNavigate(navigate: Navigate): void {
    provide(navigateKey, navigate)
}

export function useNavigate(): Navigate {
    return injectProvided(navigateKey, 'navigate')
}
