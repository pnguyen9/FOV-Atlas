/**
 * Rebuilds every contributor file in `public/data/contributors` from the published pages, run with
 * Node's type stripping from the repository root after a change to the contributor format:
 *
 *   node scripts/rebuild-contributors.ts
 */

import { rebuildContributors } from '../src/lib/storeMaintenance.ts'
import { dataFiles } from './files.ts'

const written = rebuildContributors(dataFiles(process.cwd()))

console.log(`Rebuilt ${String(written)} contributor files`)
