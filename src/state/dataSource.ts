/** The site's data for the pages, read from the published files the app root provides. */

import { inject } from 'vue'
import { createDataSource, type DataSource } from '../lib/siteData.ts'
import { publishedFilesKey } from './publishedFiles.ts'

/** Cheap to call from every page: the provided files hold the requests the pages share. */
export function useDataSource(): DataSource {
  const files = inject(publishedFilesKey)
  if (files === undefined) throw new Error('No published files were provided: the app root provides them under `publishedFilesKey`')
  return createDataSource(files)
}
