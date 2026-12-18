/**
 * Hash routing: GitHub Pages serves a single index.html, so every page lives after the `#`.
 *
 * The hash comes from the address bar and from links anyone can share, so it is parsed strictly:
 * a known page name, for a headset page a well-formed headset id with an optional tool and issue
 * to tick, for a contributor a well-formed GitHub login, for How it works a known section or its
 * page on how the measuring tools work, for Compare the radar, and for "Add a measure" an optional
 * kept measure (see `measureFile.ts`), carried as given and checked by the page that reads it.
 * Anything else is a page that doesn't exist, never a guess at the closest one.
 */

import { oneOf } from './json.ts'
import { isMeasureRoutePath, maximumEncodedLength, measureParameter, measureParameterOfLink, measureRoute } from './measureFile.ts'
import { isHeadsetId, issueNumberPattern, loginPattern, tools, type Tool } from './submission.ts'

export type PageName = 'home' | 'measure' | 'compare' | 'submit' | 'method'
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
    | { readonly page: 'tools' }
    | { readonly page: 'headset'; readonly headset: string; readonly measure?: LinkedMeasure }
    | { readonly page: 'contributor'; readonly login: string }
    | { readonly page: 'not-found' }

export const navigation: readonly { readonly page: PageName; readonly route: Route }[] = [
    { page: 'home', route: { page: 'home' } },
    { page: 'measure', route: { page: 'measure' } },
    { page: 'compare', route: { page: 'compare', view: 'table' } },
    { page: 'submit', route: { page: 'submit', measure: null } },
    { page: 'method', route: { page: 'method', section: null } },
]

/** Room for a kept measure and nothing far beyond; caps the work done on a hostile address. */
const maximumHashLength = maximumEncodedLength + 64
const notFound: Route = { page: 'not-found' }
const isMethodSection = oneOf(methodSections)

/** How it works' page on how each measuring tool works, after `method/`. */
const toolsPagePath = 'tools'
const isTool = oneOf(tools)

export function parseRoute(hash: string): Route {
    if (hash.length > maximumHashLength) return notFound
    const path = hash.startsWith('#') ? hash.slice(1) : hash

    if (path === '' || path === 'home') return { page: 'home' }

    if (path === 'submit') return { page: 'submit', measure: null }

    if (path === 'measure') return { page: 'measure' }

    if (path === 'compare') return { page: 'compare', view: 'table' }

    if (path === 'compare/radar') return { page: 'compare', view: 'radar' }

    if (isMeasureRoutePath(path)) {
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

        if (argument === toolsPagePath) return { page: 'tools' }
        return isMethodSection(argument) ? { page: 'method', section: argument } : notFound
    }
    return notFound
}

/** `<tool>/<issue>` after a headset id. */
function linkedMeasureOf(segments: readonly string[]): LinkedMeasure | null {
    const [toolName, issue, ...rest] = segments

    if (!isTool(toolName) || issue === undefined || rest.length > 0 || !issueNumberPattern.test(issue)) return null
    return { tool: toolName, issue: Number(issue) }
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
        case 'tools':
            return `#method/${toolsPagePath}`
        case 'not-found':
            return '#home'
        default:
            return `#${route.page}`
    }
}

/**
 * The navigation entry shown as current: headset and contributor pages belong to Compare, the
 * page on how the tools work to How it works.
 */
export function navigationPageOf(route: Route): PageName | null {
    if (route.page === 'headset' || route.page === 'contributor') return 'compare'

    if (route.page === 'tools') return 'method'
    return route.page === 'not-found' ? null : route.page
}

/**
 * The page a route opens, leaving out state kept inside it such as Compare's view: two routes
 * with the same key show the same page.
 */
export function pageKeyOf(route: Route): string {
    return route.page === 'compare' || route.page === 'not-found' ? route.page : routeHref(route)
}
