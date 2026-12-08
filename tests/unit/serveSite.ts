/** Stands in for the network: serves the given site files, and a 404 for anything else. */

import { createPublishedFiles, type FetchedResponse, type PublishedFiles } from '../../src/lib/publishedFiles'
import { createDataSource, type DataSource } from '../../src/lib/siteData'

export interface ServedSite {
  /** Paths below the site root, as `data/index.json`. */
  readonly files: Map<string, string>
  /** Paths that answer with a server error. */
  readonly failing: Set<string>
  readonly requested: string[]
  /** Holds back the answer for a path until the returned promise settles; answers at once by default. */
  holdBack: (path: string) => Promise<void>
  /** For the app root's `publishedFilesKey`, or `freshVisitState`. */
  readonly publishedFiles: PublishedFiles
  /** What `useDataSource()` gives the pages, for tests that call loaders directly. */
  readonly dataSource: DataSource
}

const baseUrl = '/FOV-Atlas/'

export function serveSite(files: Map<string, string> = new Map()): ServedSite {
  async function fetcher(url: string): Promise<FetchedResponse> {
    const path = url.slice(baseUrl.length)
    site.requested.push(path)
    await site.holdBack(path)
    const body = site.files.get(path)
    const status = site.failing.has(path) ? 500 : body === undefined ? 404 : 200
    return { ok: status === 200, status, text: () => Promise.resolve(body ?? '') }
  }
  const publishedFiles = createPublishedFiles({ fetcher, baseUrl })
  const site: ServedSite = {
    files,
    failing: new Set(),
    requested: [],
    holdBack: () => Promise.resolve(),
    publishedFiles,
    dataSource: createDataSource(publishedFiles),
  }
  return site
}
