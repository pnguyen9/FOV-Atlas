/**
 * Hash routing: GitHub Pages serves a single index.html, so every page lives after the `#`.
 *
 * The hash comes from the address bar and from links anyone can share, so it is parsed strictly:
 * a known page name, for a headset page a well-formed headset id with an optional tool and issue
 * to tick, for a contributor a well-formed GitHub login, for How it works a known section, for
 * Compare the radar, and for "Add a measure" an optional kept measure (see `measureFile.ts`),
 * carried as given and checked by the page that reads it. Anything else is a page that doesn't exist, never a guess at
 * the closest one.
 */

import { onBeforeUnmount, readonly, ref, type Ref } from 'vue'
import { maximumEncodedLength, measureParameter, measureParameterOfLink, measureRoute, legacyMeasureRoute } from './measureFile.ts'
import { isHeadsetId, loginPattern, tools, type Tool } from './submission.ts'

export const pageNames = ['home', 'measure', 'compare', 'submit', 'method'] as const
export type PageName = (typeof pageNames)[number]
export const methodSections = ['credits', 'highest'] as const
export type MethodSection = (typeof methodSections)[number]

export type CompareView = 'table' | 'radar'

/** A published measure a headset link opens ticked, with its tool chosen. */
export interface LinkedMeasure {
  readonly tool: Tool
  readonly issue: number
}

export type Route =
  | { readonly page: 'home' | 'measure' }
  | { readonly page: 'submit'; readonly measure: string | null }
  | { readonly page: 'compare'; readonly view: CompareView }
  | { readonly page: 'method'; readonly section: MethodSection | null }
  | { readonly page: 'headset'; readonly headset: string; readonly measure?: LinkedMeasure }
  | { readonly page: 'contributor'; readonly login: string }
  | { readonly page: 'not-found' }

export const navigation: readonly { readonly page: PageName; readonly route: Route; readonly label: string }[] = [
  { page: 'home', route: { page: 'home' }, label: 'Home' },
  { page: 'measure', route: { page: 'measure' }, label: 'Measure' },
  { page: 'compare', route: { page: 'compare', view: 'table' }, label: 'Compare' },
  { page: 'submit', route: { page: 'submit', measure: null }, label: 'Add a measure' },
  { page: 'method', route: { page: 'method', section: null }, label: 'How it works' },
]

/** Room for a kept measure and nothing far beyond; caps the work done on a hostile address. */
const maximumHashLength = maximumEncodedLength + 64
const notFound: Route = { page: 'not-found' }

export function parseRoute(hash: string): Route {
  if (hash.length > maximumHashLength) return notFound
  const path = hash.startsWith('#') ? hash.slice(1) : hash
  if (path === '' || path === 'home') return { page: 'home' }
  if (path === 'submit') return { page: 'submit', measure: null }
  if (path === 'measure') return { page: 'measure' }
  if (path === 'compare') return { page: 'compare', view: 'table' }
  if (path === 'compare/radar') return { page: 'compare', view: 'radar' }
  if (path.startsWith(`${measureRoute}?`) || path.startsWith(`${legacyMeasureRoute}?`)) {
    const measure = measureParameterOfLink(`#${path}`)
    return measure === null ? notFound : { page: 'submit', measure }
  }
  const [name, argument, ...rest] = path.split('/')
  if (name === 'headset' && argument !== undefined && isHeadsetId(argument)) {
    if (rest.length === 0) return { page: 'headset', headset: argument }
    const measure = linkedMeasureOf(rest)
    return measure === null ? notFound : { page: 'headset', headset: argument, measure }
  }
  if (rest.length > 0) return notFound
  if (name === 'contributor') return argument !== undefined && loginPattern.test(argument) ? { page: 'contributor', login: argument } : notFound
  if (name === 'method') {
    if (argument === undefined) return { page: 'method', section: null }
    const section = methodSections.find((candidate) => candidate === argument)
    return section === undefined ? notFound : { page: 'method', section }
  }
  return notFound
}

/** `<tool>/<issue>` after a headset id. */
function linkedMeasureOf(segments: readonly string[]): LinkedMeasure | null {
  const [toolName, issue, ...rest] = segments
  const tool = tools.find((candidate) => candidate === toolName)
  if (tool === undefined || issue === undefined || rest.length > 0 || !/^[1-9]\d{0,8}$/.test(issue)) return null
  return { tool, issue: Number(issue) }
}

export function routeHref(route: Route): string {
  switch (route.page) {
    case 'headset':
      return route.measure === undefined
        ? `#headset/${route.headset}`
        : `#headset/${route.headset}/${route.measure.tool}/${String(route.measure.issue)}`
    case 'contributor':
      return `#contributor/${route.login}`
    case 'compare':
      return route.view === 'radar' ? '#compare/radar' : '#compare'
    case 'submit':
      return route.measure === null ? '#submit' : `#${measureRoute}?${measureParameter}=${encodeURIComponent(route.measure)}`
    case 'method':
      return route.section === null ? '#method' : `#method/${route.section}`
    case 'not-found':
      return '#home'
    default:
      return `#${route.page}`
  }
}

/** The navigation entry shown as current: headset and contributor pages belong to Compare. */
export function navigationPageOf(route: Route): PageName | null {
  if (route.page === 'headset' || route.page === 'contributor') return 'compare'
  return route.page === 'not-found' ? null : route.page
}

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
