/**
 * The page the address bar shows, as reactive state: `parseRoute` reads the hash each time it
 * changes. The app root passes the browser's window as the source and provides `navigate` over the
 * same window; tests pass a fake source and provide a navigate that records where it was sent.
 */

import { inject, onBeforeUnmount, provide, readonly, ref, type InjectionKey, type Ref } from 'vue'
import { parseRoute, routeHref, type Route } from '../lib/hashRoute.ts'

export interface HashSource {
  readonly location: { hash: string }
  addEventListener(type: 'hashchange', listener: () => void): void
  removeEventListener(type: 'hashchange', listener: () => void): void
}

/** The current route, following the address bar until the calling component unmounts. */
export function useHashRoute(source: HashSource): Readonly<Ref<Route>> {
  const route = ref<Route>(parseRoute(source.location.hash))
  const update = (): void => {
    route.value = parseRoute(source.location.hash)
  }
  source.addEventListener('hashchange', update)
  onBeforeUnmount(() => {
    source.removeEventListener('hashchange', update)
  })
  return readonly(route)
}

/** Opens another page from code, as following a link to it would. */
export type Navigate = (route: Route) => void

/** Writes the route into the source's hash, so `useHashRoute` over the same source follows it. */
export function hashNavigate(source: HashSource): Navigate {
  return (route) => {
    source.location.hash = routeHref(route)
  }
}

export const navigateKey: InjectionKey<Navigate> = Symbol('navigate')

export function provideNavigate(navigate: Navigate): void {
  provide(navigateKey, navigate)
}

export function useNavigate(): Navigate {
  const navigate = inject(navigateKey)
  if (navigate === undefined) throw new Error('No navigate was provided: the app root provides it with `provideNavigate`')
  return navigate
}
