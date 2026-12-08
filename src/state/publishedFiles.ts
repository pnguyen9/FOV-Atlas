/**
 * The published files of the site, provided once by the app root, which binds them to the browser's
 * fetch. Kept apart from `dataSource.ts` so the root loads none of the data checks, which only the
 * pages that list measures need.
 */

import type { InjectionKey } from 'vue'
import type { PublishedFiles } from '../lib/publishedFiles.ts'

export const publishedFilesKey: InjectionKey<PublishedFiles> = Symbol('published files')
