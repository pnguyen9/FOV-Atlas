/**
 * Turns the bare VR Headset Picker `results` value in the Measure field of each stored VR Headset
 * Picker issue into the full share link, which GitHub shows as a link. Needs the GitHub CLI (`gh`),
 * signed in with the right to edit the repository's issues. Run with Node's type stripping from
 * the repository root; without `--apply` it only lists what it would change:
 *
 *   node scripts/link-vrhp-issues.ts
 *   node scripts/link-vrhp-issues.ts --apply
 *
 * Each edit runs the submission workflow again, which reads the link to the same `results` value,
 * stores an identical entry and comments on the issue once more. A body is only rewritten when the
 * rewrite reads back as the very same submission (`vrhpBodyWithFullLink`).
 */

import { execFileSync } from 'node:child_process'
import { readIssueForm, repository, vrhpBodyWithFullLink } from '../src/lib/issueForm.ts'
import { headsetsOf, indexPath, listedEntriesOf, pagePath, parseIndex, parsePage } from '../src/lib/submissionStore.ts'
import { dataFiles } from './files.ts'

const apply = process.argv.includes('--apply')
const files = dataFiles(process.cwd())

const index = parseIndex(files.read(indexPath) ?? '')
if (index === null) throw new Error(`${indexPath} is missing or corrupt`)

/** The stored VR Headset Picker issues whose measure was sent as a link. */
const issues = [...headsetsOf(index, 'vrhp')].flatMap(([headset, { pages }]) =>
  Array.from({ length: pages }, (_, pageNumber) => {
    const page = parsePage(files.read(pagePath('vrhp', headset, pageNumber)) ?? '', 'vrhp', headset, pageNumber)
    if (page === null) throw new Error(`${pagePath('vrhp', headset, pageNumber)} is missing or corrupt`)
    return listedEntriesOf(page)
      .filter(({ entry }) => entry.submission.provenance.input === 'link')
      .map(({ issue }) => issue)
  }).flat(),
)

const gh = (parameters: readonly string[], input?: string): string =>
  execFileSync('gh', [...parameters, '--repo', repository], { encoding: 'utf8', input })

function bodyOf(issue: number): string {
  const answer: unknown = JSON.parse(gh(['issue', 'view', String(issue), '--json', 'body']))
  const body: unknown = typeof answer === 'object' && answer !== null ? new Map(Object.entries(answer)).get('body') : undefined
  if (typeof body !== 'string') throw new Error(`Issue ${String(issue)}: no body in gh's answer`)
  return body
}

let changed = 0
for (const issue of issues.sort((first, second) => first - second)) {
  const body = bodyOf(issue)
  const form = readIssueForm(body)
  const measure = form.ok ? form.fields.measure : '(not the submission form)'
  const rewritten = vrhpBodyWithFullLink(body)
  if (rewritten === null) {
    console.log(`#${String(issue)}: left alone, Measure is ${measure}`)
    continue
  }
  changed += 1
  console.log(`#${String(issue)}: bare value ${measure}`)
  if (apply) {
    gh(['issue', 'edit', String(issue), '--body-file', '-'], rewritten)
    console.log(`#${String(issue)}: now the share link`)
  }
}
console.log(apply ? `Edited ${String(changed)} issues.` : `${String(changed)} issues to edit; run again with --apply to edit them.`)
