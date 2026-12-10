/**
 * Gives every stored measure without a creation date the day its issue was opened, read from the
 * public GitHub API without a token (60 requests an hour, one per undated measure). Run with
 * Node's type stripping from the repository root:
 *
 *   node scripts/backfill-created.ts
 *
 * Nothing is written unless every request succeeds. Each date is checked before it is stored.
 */

import { repository } from '../src/lib/issueForm.ts'
import { backfillCreated } from '../src/lib/storeMaintenance.ts'
import { dataFiles } from './files.ts'

const maximumResponseLength = 1_000_000

/** The issue's `created_at` as GitHub gives it, or undefined when the answer is not that issue. */
async function createdAtOf(issue: number): Promise<unknown> {
    const response = await fetch(`https://api.github.com/repos/${repository}/issues/${String(issue)}`, {
        headers: { 'Accept': 'application/vnd.github+json', 'User-Agent': 'fov-atlas-backfill', 'X-GitHub-Api-Version': '2022-11-28' },
        redirect: 'error',
        signal: AbortSignal.timeout(20_000),
    })

    if (!response.ok) throw new Error(`Issue ${String(issue)}: HTTP ${String(response.status)}`)
    const text = await response.text()

    if (text.length > maximumResponseLength) throw new Error(`Issue ${String(issue)}: answer too long`)
    const answer: unknown = JSON.parse(text)

    if (typeof answer !== 'object' || answer === null) return undefined
    const fields = new Map(Object.entries(answer))

    return fields.get('number') === issue ? fields.get('created_at') : undefined
}

const { dated, undated } = await backfillCreated(dataFiles(process.cwd()), createdAtOf)

console.log(`Dated ${String(dated.length)} measures: ${dated.join(', ')}`)

if (undated.length > 0) console.log(`Left undated, no valid date: ${undated.join(', ')}`)
