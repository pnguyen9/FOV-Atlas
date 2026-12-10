/** The site's data for the pages, read from the published files the app root provides. */

import { createDataSource, type DataSource } from '../lib/siteData.ts'
import { injectProvided } from './provided.ts'
import { publishedFilesKey } from './publishedFiles.ts'

/** Cheap to call from every page: the provided files hold the requests the pages share. */
export function useDataSource(): DataSource {
    return createDataSource(injectProvided(publishedFilesKey, 'published files'))
}
