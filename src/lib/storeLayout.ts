/**
 * Where the store's data files sit in the repository and how submissions are split across them.
 * Per tool and headset, the accepted issues fill pages of `entriesPerPage` entries that the site
 * loads one at a time, and an aggregate of all of them holds everything the compare pages need.
 * `index.json` lists each headset's count and number of pages. The issue lookups, of
 * `issuesPerLookup` issues each and kept for the Action only, say where each issue is stored, so
 * the Action never has to read other headsets. A contributor file per person lists where each of
 * their measures is stored, for the page that shows everything one person sent. Tools never share
 * a file, so nothing combines across tools.
 */

import type { Tool } from './submission.ts'

export const dataRoot = 'public/data'
export const indexPath = `${dataRoot}/index.json`

/** A page fills up to this many entries; the site loads a headset's submissions one page at a time. */
export const entriesPerPage = 100
export const pagePath = (tool: Tool, headset: string, page: number): string =>
    `${dataRoot}/submissions/${tool}/${headset}/${String(page)}.json`
export const aggregatePath = (tool: Tool, headset: string): string => `${dataRoot}/aggregates/${tool}/${headset}.json`

/** Issue numbers per lookup file, so that finding an issue reads one small file. */
export const issuesPerLookup = 1000
export const lookupNumberOf = (issue: number): number => Math.floor(issue / issuesPerLookup)
/** Only the Action reads the lookups, so they sit outside the published site. */
export const lookupRoot = 'data/issues'
export const lookupPath = (lookup: number): string => `${lookupRoot}/${String(lookup)}.json`

/**
 * The directory a data file path the store builds lives in: lowercase ids and page numbers below
 * `dataRoot` or `lookupRoot`. Null for any other path, which was not built here.
 */
export function dataRootOf(path: string): string | null {
    const root = [dataRoot, lookupRoot].find((candidate) => path.startsWith(`${candidate}/`))

    if (root === undefined || !path.endsWith('.json')) return null
    const segments = path.slice(root.length + 1, -'.json'.length).split('/')

    return segments.every((segment) => /^[a-z0-9-]+$/.test(segment)) ? root : null
}

/**
 * Where a person's measures are listed, one file per GitHub login. Logins are case-insensitive on
 * GitHub, so the file is named after the lowercase login and any spelling of it finds the file.
 */
export const contributorPath = (login: string): string => `${dataRoot}/contributors/${login.toLowerCase()}.json`
