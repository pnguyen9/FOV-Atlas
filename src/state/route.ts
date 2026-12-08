/**
 * The page the address bar shows, as reactive state: `parseRoute` reads the hash each time it
 * changes. The app root passes the browser's window as the source; tests pass a fake one.
 */

import { onBeforeUnmount, readonly, ref, type Ref } from 'vue'
import { parseRoute, type Route } from '../lib/hashRoute.ts'

export interface HashSource {
  readonly location: { readonly hash: string }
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
