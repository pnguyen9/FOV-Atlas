/**
 * Submissions as the site serves them, per tool and headset: the accepted issues split into pages
 * the site loads one at a time, and an aggregate of all of them, which is all the compare pages
 * need to load. `index.json` lists each headset's count and number of pages, and the issue
 * lookups, kept for the Action only, say where each issue is stored, so it never has to read
 * other headsets. A contributor file per person lists where each of their measures is stored, for
 * the page that shows everything one person sent.
 *
 * An aggregate is split into cells, one per combination of the soft filters with a closed set of
 * values (face fit, tuning, gaze). Each cell keeps count, sum, sum of squares and max per direction
 * and per figure (`figuresOf`), so the site combines any selection of cells into
 * a mean, a spread and a maximum without the raw values. Each cell also keeps its first measure in
 * every ranking (`measureRanking.ts`), and the first of a selection is the first of its cells'
 * firsts, so the site shows one whole measure as the highest without loading the pages. Tools
 * never share a file, so nothing combines across tools.
 */

import { toCenti } from './degrees.ts'
import { isCount, isPlainObject, isPositiveCount, parseJson } from './json.ts'
import { isAhead, ranksOf, type MeasureFigures, type Rank, type Ranking } from './measureRanking.ts'
import {
  angleOriginOf,
  hasViewArea,
  eyeDepths,
  gazes,
  isHeadsetId,
  issueNumberPattern,
  loginPattern,
  noseBridges,
  tools,
  type Direction,
  type EyeDepth,
  type EyeMeasures,
  type Gaze,
  type NoseBridge,
  type Submission,
  type Tool,
} from './submission.ts'
import { viewAreasOf } from './viewArea.ts'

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

/** The version every data file the store writes carries, aggregates aside. */
export const formatVersion = 1
/** The version of the aggregates, which carry each cell's first measures (see `Leader`). */
export const aggregateVersion = 3

/**
 * Where a person's measures are listed, one file per GitHub login. Logins are case-insensitive on
 * GitHub, so the file is named after the lowercase login and any spelling of it finds the file.
 */
export const contributorPath = (login: string): string => `${dataRoot}/contributors/${login.toLowerCase()}.json`

export interface StoredEntry {
  /** The issue author's public GitHub login, shown next to the measure. */
  readonly author: string
  /** When the issue was opened, as GitHub gives it (see `isIssueTimestamp`); left out when not known. */
  readonly created?: string
  readonly submission: Submission
}

const issueTimestampPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/

/**
 * A UTC timestamp to the second as GitHub's API writes it, such as `2026-11-24T09:15:02Z`, naming
 * a day that exists.
 */
export function isIssueTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || !issueTimestampPattern.test(value)) return false
  const time = Date.parse(value)
  return Number.isFinite(time) && new Date(time).toISOString() === `${value.slice(0, -1)}.000Z`
}

/** The day of an issue timestamp, such as `2026-11-24`. */
export const issueDateOf = (timestamp: string): string => timestamp.slice(0, 'yyyy-mm-dd'.length)

/**
 * Up to `entriesPerPage` entries of one tool and headset. Entries are appended to the last page
 * and keep their page until withdrawn, because the issue lookup names it; higher pages hold later
 * submissions, and a withdrawal leaves a gap on its page.
 */
export interface Page {
  readonly version: typeof formatVersion
  readonly tool: Tool
  readonly headset: string
  readonly page: number
  /** Keyed by issue number. */
  readonly entries: Readonly<Record<string, StoredEntry>>
}

/** A published measure and the issue it was sent in. */
export interface ListedEntry {
  readonly issue: number
  readonly entry: StoredEntry
}

/** A page's measures with their issue numbers. */
export const listedEntriesOf = (page: Page): ListedEntry[] =>
  Object.entries(page.entries).map(([issue, entry]) => ({ issue: Number(issue), entry }))

/** Where an issue's entry is stored. */
export interface Location {
  readonly tool: Tool
  readonly headset: string
  readonly page: number
}

/** The stored issues numbered from `lookup * issuesPerLookup` up to the next lookup. */
export interface IssueLookup {
  readonly version: typeof formatVersion
  readonly lookup: number
  /** Keyed by issue number. */
  readonly issues: Readonly<Record<string, Location>>
}

/**
 * Every published measure of one person, across tools and headsets, so that the site shows them
 * all after reading one small file and the pages it names.
 */
export interface ContributorMeasures {
  readonly version: typeof formatVersion
  /** The login as GitHub spells it on the person's latest stored measure. */
  readonly author: string
  /** Keyed by issue number. */
  readonly measures: Readonly<Record<string, Location>>
}

/** `count`, `sum` and `sumsq` add up across cells; `max` combines by taking the largest. */
export interface Stat {
  readonly count: number
  readonly sum: number
  readonly sumsq: number
  readonly max: number
}

/**
 * Figures worked out from each measure, in degrees but for the areas. Which ones a measure has
 * depends on its tool and on whether it carries the rendered field of view of its own headset:
 *
 * - `horizontal`, `vertical`, `overlap`: both eyes together, for tools whose angles all start
 *   straight ahead of the head (every tool but VR Headset Picker).
 * - `area`, `overlapArea`: what either eye and both eyes at once see, in percent of the half
 *   sphere in front, for the tools that outline each eye from straight ahead (`viewArea.ts`).
 * - `leftWidth` … `rightHeight`: each eye on its own, for VR Headset Picker, whose angles start
 *   at the centre of each eye's picture. Adding the left eye's left angle to the right eye's
 *   right angle would mix two starting points on headsets that turn each eye's picture outward.
 * - `rendered…`: what the measure's own headset reports it draws, in the tool's convention.
 * - `…PastRendered`: the measured figure minus the rendered one, worked out per measure, so the
 *   gap always sets a measure against its own headset. Below zero for every measure that stays
 *   inside what is drawn; the highest is the smallest gap.
 */
export const figureNames = [
  'horizontal',
  'vertical',
  'overlap',
  'area',
  'overlapArea',
  'leftWidth',
  'leftHeight',
  'rightWidth',
  'rightHeight',
  'renderedHorizontal',
  'renderedOverlap',
  'renderedLeftWidth',
  'renderedLeftHeight',
  'renderedRightWidth',
  'renderedRightHeight',
  'horizontalPastRendered',
  'leftWidthPastRendered',
  'leftHeightPastRendered',
  'rightWidthPastRendered',
  'rightHeightPastRendered',
] as const
export type FigureName = (typeof figureNames)[number]
/** The figures that can be below zero. */
export const signedFigures: readonly FigureName[] = figureNames.filter((figure) => figure.endsWith('PastRendered'))


/**
 * The measure that comes first in one ranking (see `measureRanking.ts`), with what the site shows
 * of it, so that it never needs the pages to draw or list it.
 */
export interface Leader {
  readonly issue: number
  readonly author: string
  readonly rank: Rank
  readonly figures: MeasureFigures
  /** Its angles, kept for the highest's first only, which the radar draws whole. */
  readonly measures?: EyeMeasures
}

export type Leaders = Readonly<Partial<Record<Ranking, Leader>>>

export interface CellStats {
  readonly left: Partial<Record<Direction, Stat>>
  readonly right: Partial<Record<Direction, Stat>>
  readonly figures: Partial<Record<FigureName, Stat>>
  /** The first measure of the cell in each ranking its tool has; combines by taking the first of them. */
  readonly leaders: Leaders
}

export interface Aggregate {
  readonly version: typeof aggregateVersion
  readonly tool: Tool
  readonly headset: string
  readonly count: number
  /** Keyed by `cellKey`. */
  readonly cells: Readonly<Record<string, CellStats>>
}

export interface HeadsetSummary {
  readonly count: number
  /** Pages `0` to `pages - 1` all exist; the last one is never empty. */
  readonly pages: number
}

export interface DataIndex {
  readonly version: typeof formatVersion
  /** Per tool and headset; only headsets with stored submissions are listed. */
  readonly headsets: Readonly<Partial<Record<Tool, Readonly<Record<string, HeadsetSummary>>>>>
  /**
   * The headsets with an averaged rendered field of view (see `renderedAverage.ts`) and how many
   * measures it pools. Left out while there is none.
   */
  readonly rendered?: Readonly<Record<string, number>>
}

export const tunings = ['stock', 'modded', 'tuned', 'both'] as const
export type Tuning = (typeof tunings)[number]

export function tuningOf({ tuning }: Submission): Tuning {
  if (tuning.physicallyModded) return tuning.driverTuned ? 'both' : 'modded'
  return tuning.driverTuned ? 'tuned' : 'stock'
}

/** `<eye depth>|<nose bridge>|<tuning>|<gaze>` */
export function cellKey(submission: Submission): string {
  return [submission.face.eyeDepth, submission.face.noseBridge, tuningOf(submission), submission.gaze].join('|')
}

export interface CellKeyParts {
  readonly eyeDepth: EyeDepth
  readonly noseBridge: NoseBridge
  readonly tuning: Tuning
  readonly gaze: Gaze
}

/** The soft filter values a `cellKey` names, or null for a key `cellKey` can't build. */
export function cellKeyParts(key: string): CellKeyParts | null {
  const parts = key.split('|')
  const [eyeDepth, noseBridge, tuning, gaze] = parts
  const isOf = <Value extends string>(choices: readonly Value[], value: string | undefined): value is Value =>
    (choices as readonly (string | undefined)[]).includes(value)
  if (
    parts.length !== 4 ||
    !isOf(eyeDepths, eyeDepth) ||
    !isOf(noseBridges, noseBridge) ||
    !isOf(tunings, tuning) ||
    !isOf(gazes, gaze)
  ) {
    return null
  }
  return { eyeDepth, noseBridge, tuning, gaze }
}

export const emptyPage = (tool: Tool, headset: string, page: number): Page => ({
  version: formatVersion,
  tool,
  headset,
  page,
  entries: {},
})
export const emptyLookup = (lookup: number): IssueLookup => ({ version: formatVersion, lookup, issues: {} })
/** The figures of a headset with no published measure of the tool. */
export const emptyAggregate = (tool: Tool, headset: string): Aggregate => ({ version: aggregateVersion, tool, headset, count: 0, cells: {} })
export const emptyIndex = (): DataIndex => ({ version: formatVersion, headsets: {} })
export const emptyContributor = (author: string): ContributorMeasures => ({ version: formatVersion, author, measures: {} })

export function withEntry(page: Page, issue: number, entry: StoredEntry): Page {
  return { ...page, entries: Object.fromEntries([...Object.entries(page.entries), [String(issue), entry]]) }
}

export function withoutEntry(page: Page, issue: number): Page {
  return { ...page, entries: Object.fromEntries(Object.entries(page.entries).filter(([key]) => key !== String(issue))) }
}

/** Issue locations with one set or, for null, dropped; ordered by issue number. */
function withIssueLocation(
  issues: Readonly<Record<string, Location>>,
  issue: number,
  location: Location | null,
): Record<string, Location> {
  const kept = Object.entries(issues).filter(([key]) => key !== String(issue))
  if (location !== null) kept.push([String(issue), location])
  return Object.fromEntries(kept.sort(([first], [second]) => Number(first) - Number(second)))
}

export function withLocation(lookup: IssueLookup, issue: number, location: Location | null): IssueLookup {
  return { ...lookup, issues: withIssueLocation(lookup.issues, issue, location) }
}

/** The person's measures with one issue moved, added or, for null, dropped, under the author's current spelling. */
export function withContributorMeasure(
  contributor: ContributorMeasures,
  author: string,
  issue: number,
  location: Location | null,
): ContributorMeasures {
  return { ...contributor, author, measures: withIssueLocation(contributor.measures, issue, location) }
}

/** Pages are written only by the submission Action, so this checks the frame, not each value. */
export function parsePage(json: string, tool: Tool, headset: string, pageNumber: number): Page | null {
  const page = parseJson(json) as Partial<Page> | null | undefined
  if (page?.version !== formatVersion || page.tool !== tool || page.headset !== headset || page.page !== pageNumber) return null
  const entries: unknown = page.entries
  if (!isPlainObject(entries)) return null
  const entriesValid = Object.entries(entries as Record<string, Partial<StoredEntry> | null>).every(
    ([issue, entry]) =>
      issueNumberPattern.test(issue) &&
      typeof entry?.author === 'string' &&
      (entry.created === undefined || isIssueTimestamp(entry.created)) &&
      entry.submission?.tool === tool &&
      entry.submission.headset === headset,
  )
  return entriesValid && Object.keys(entries).length <= entriesPerPage ? (page as Page) : null
}

/**
 * Lookups are written only by the submission Action, but every location in one becomes a file
 * path, so each is checked in full: a known tool, a valid headset id, a page number, and an issue
 * that belongs in this lookup.
 */
export function parseLookup(json: string, lookupNumber: number): IssueLookup | null {
  const lookup = parseJson(json) as Partial<IssueLookup> | null | undefined
  if (lookup?.version !== formatVersion || lookup.lookup !== lookupNumber) return null
  const issues: unknown = lookup.issues
  if (!isPlainObject(issues)) return null
  const issuesValid = Object.entries(issues).every(
    ([issue, location]) => issueNumberPattern.test(issue) && lookupNumberOf(Number(issue)) === lookupNumber && isLocation(location),
  )
  return issuesValid ? (lookup as IssueLookup) : null
}

function isLocation(value: unknown): value is Location {
  if (!isPlainObject(value) || Object.keys(value).length !== 3) return false
  const { tool, headset, page } = value
  return tools.includes(tool as Tool) && typeof headset === 'string' && isHeadsetId(headset) && isCount(page)
}

/** A person never sends anywhere near this many measures; caps the pages one file makes the site load. */
export const maximumContributorMeasures = 1000

/**
 * Read by the Action and by the site, which loads the pages it names, so every location is
 * checked in full, and the file must belong to `login` in any spelling.
 */
export function parseContributor(json: string, login: string): ContributorMeasures | null {
  const contributor = parseJson(json) as Partial<ContributorMeasures> | null | undefined
  if (contributor?.version !== formatVersion || Object.keys(contributor).length !== 3) return null
  const { author, measures } = contributor
  if (typeof author !== 'string' || !loginPattern.test(author) || author.toLowerCase() !== login.toLowerCase()) return null
  if (!isPlainObject(measures)) return null
  const entries = Object.entries(measures)
  const measuresValid = entries.every(([issue, location]) => issueNumberPattern.test(issue) && isLocation(location))
  return measuresValid && entries.length <= maximumContributorMeasures ? (contributor as ContributorMeasures) : null
}

/** The index names the headset files to read, so its ids and numbers are checked in full. */
export function parseIndex(json: string): DataIndex | null {
  const index = parseJson(json) as Partial<DataIndex> | null | undefined
  const headsets: unknown = index?.headsets
  if (index?.version !== formatVersion || !isPlainObject(headsets)) return null
  const rendered: unknown = index.rendered
  if (
    rendered !== undefined &&
    !(isPlainObject(rendered) && Object.entries(rendered).every(([headset, count]) => isHeadsetId(headset) && isPositiveCount(count)))
  ) {
    return null
  }
  const headsetsValid = Object.entries(headsets).every(
    ([tool, summaries]) =>
      tools.includes(tool as Tool) &&
      isPlainObject(summaries) &&
      Object.entries(summaries).every(
        ([headset, summary]) =>
          isHeadsetId(headset) &&
          isPlainObject(summary) &&
          isPositiveCount(summary.count) &&
          isPositiveCount(summary.pages),
      ),
  )
  return headsetsValid ? (index as DataIndex) : null
}

/** The headsets measured with a tool and their summaries; empty when the tool has none. */
export function headsetsOf(index: DataIndex, tool: Tool): ReadonlyMap<string, HeadsetSummary> {
  return new Map(Object.entries(new Map(Object.entries(index.headsets)).get(tool) ?? {}))
}

export function withSummary(index: DataIndex, tool: Tool, headset: string, summary: HeadsetSummary | null): DataIndex {
  const byTool = new Map(Object.entries(index.headsets))
  const summaries = new Map(Object.entries(byTool.get(tool) ?? {}))
  if (summary === null) summaries.delete(headset)
  else summaries.set(headset, summary)
  if (summaries.size > 0) byTool.set(tool, Object.fromEntries([...summaries].sort(([first], [second]) => first.localeCompare(second))))
  else byTool.delete(tool)
  return { ...index, headsets: Object.fromEntries(byTool) }
}

/** Lists a headset's averaged rendered field of view with the measures it pools, or drops it for null. */
export function withRendered(index: DataIndex, headset: string, measures: number | null): DataIndex {
  const rendered = new Map(Object.entries(index.rendered ?? {}))
  if (measures === null) rendered.delete(headset)
  else rendered.set(headset, measures)
  const { headsets, version } = index
  if (rendered.size === 0) return { version, headsets }
  return { version, headsets, rendered: Object.fromEntries([...rendered].sort(([first], [second]) => first.localeCompare(second))) }
}

/** Running sums of one value in hundredths of a degree (see `toCenti`), so that they stay exact. */
export interface Accumulator {
  count: number
  sum: number
  sumsq: number
  min: number
  max: number
}

export function accumulate<Key>(accumulators: Map<Key, Accumulator>, key: Key, degrees: number): void {
  const centi = toCenti(degrees)
  const accumulator = accumulators.get(key) ?? { count: 0, sum: 0, sumsq: 0, min: centi, max: centi }
  accumulator.count += 1
  accumulator.sum += centi
  accumulator.sumsq += centi * centi
  accumulator.min = Math.min(accumulator.min, centi)
  accumulator.max = Math.max(accumulator.max, centi)
  accumulators.set(key, accumulator)
}

/** The accumulated value back in degrees; its lowest is `accumulator.min / 100` for files that keep it. */
export const statOf = ({ count, sum, sumsq, max }: Accumulator): Stat => ({ count, sum: sum / 100, sumsq: sumsq / 10_000, max: max / 100 })

function statsOf(accumulators: Map<string, Accumulator>, prefix: string): Record<string, Stat> {
  return Object.fromEntries(
    [...accumulators].filter(([key]) => key.startsWith(prefix)).map(([key, accumulator]) => [key.slice(prefix.length), statOf(accumulator)]),
  )
}

type Figures = Partial<Record<FigureName, number>>

/** Sums and differences in hundredths of a degree, so that a figure carries no float residue. */
const sumOf = (first: number | undefined, second: number | undefined): number | undefined =>
  first === undefined || second === undefined ? undefined : (toCenti(first) + toCenti(second)) / 100
const differenceOf = (first: number | undefined, second: number | undefined): number | undefined =>
  first === undefined || second === undefined ? undefined : (toCenti(first) - toCenti(second)) / 100

function definedOnly(figures: Readonly<Record<string, number | undefined>>): Figures {
  return Object.fromEntries(Object.entries(figures).filter(([, value]) => value !== undefined))
}

function perEyeFigures({ measures, ceiling }: Pick<Submission, 'measures' | 'ceiling'>): Figures {
  const { left, right } = measures
  const measured = {
    leftWidth: sumOf(left.left, left.right),
    leftHeight: sumOf(left.up, left.down),
    rightWidth: sumOf(right.left, right.right),
    rightHeight: sumOf(right.up, right.down),
  }
  if (ceiling.source !== 'link') return definedOnly(measured)
  const { totals } = ceiling
  return definedOnly({
    ...measured,
    renderedHorizontal: totals.binocularHorizontal,
    renderedOverlap: totals.binocularHorizontalOverlap,
    renderedLeftWidth: totals.leftHorizontal,
    renderedLeftHeight: totals.leftVertical,
    renderedRightWidth: totals.rightHorizontal,
    renderedRightHeight: totals.rightVertical,
    leftWidthPastRendered: differenceOf(measured.leftWidth, totals.leftHorizontal),
    leftHeightPastRendered: differenceOf(measured.leftHeight, totals.leftVertical),
    rightWidthPastRendered: differenceOf(measured.rightWidth, totals.rightHorizontal),
    rightHeightPastRendered: differenceOf(measured.rightHeight, totals.rightVertical),
  })
}

/** Both eyes' horizontal, vertical and overlap, for angles that all start straight ahead of the head. */
export function bothEyeFiguresOf({ left, right }: EyeMeasures): Figures {
  const leftVertical = sumOf(left.up, left.down)
  const rightVertical = sumOf(right.up, right.down)
  return definedOnly({
    horizontal: sumOf(left.left, right.right),
    vertical: leftVertical === undefined || rightVertical === undefined ? undefined : Math.max(leftVertical, rightVertical),
    overlap: sumOf(left.right, right.left),
  })
}

function bothEyeFigures({ tool, measures, ceiling }: Pick<Submission, 'tool' | 'measures' | 'ceiling'>): Figures {
  const measured = hasViewArea(tool) ? definedOnly({ ...bothEyeFiguresOf(measures), ...viewAreasOf(measures) }) : bothEyeFiguresOf(measures)
  if (ceiling.source !== 'measured') return measured
  const renderedHorizontal = sumOf(ceiling.left.left, ceiling.right.right)
  return definedOnly({
    ...measured,
    renderedHorizontal,
    renderedOverlap: sumOf(ceiling.left.right, ceiling.right.left),
    horizontalPastRendered: differenceOf(measured.horizontal, renderedHorizontal),
  })
}

/** The figures a measure adds to its cell, and the site shows for a single measure. */
export function figuresOf(submission: Pick<Submission, 'tool' | 'measures' | 'ceiling'>): Figures {
  return angleOriginOf(submission.tool) === 'picture' ? perEyeFigures(submission) : bothEyeFigures(submission)
}

/** Of two leaders of the same ranking, the one that comes first. */
export const firstLeader = (first: Leader | undefined, second: Leader): Leader =>
  first === undefined || isAhead(second, first) ? second : first

function cellOf(entries: readonly ListedEntry[]): CellStats {
  const accumulators = new Map<string, Accumulator>()
  const leaders = new Map<Ranking, Leader>()
  const add = (prefix: string, values: Readonly<Record<string, number>>): void => {
    for (const [key, degrees] of Object.entries(values)) accumulate(accumulators, `${prefix}${key}`, degrees)
  }
  for (const { issue, entry } of entries) {
    const { submission, author } = entry
    const figures = figuresOf(submission)
    add('left:', submission.measures.left)
    add('right:', submission.measures.right)
    add('figure:', figures)
    for (const [ranking, rank] of Object.entries(ranksOf(submission.tool, figures, submission.measures)) as [Ranking, Rank][]) {
      const leader: Leader = { issue, author, rank, figures, ...(ranking === 'highest' ? { measures: submission.measures } : {}) }
      leaders.set(ranking, firstLeader(leaders.get(ranking), leader))
    }
  }
  return {
    left: statsOf(accumulators, 'left:'),
    right: statsOf(accumulators, 'right:'),
    figures: statsOf(accumulators, 'figure:'),
    leaders: Object.fromEntries(leaders),
  }
}

/** Rebuilt from all of a headset's pages on every change: a maximum cannot be taken back out. */
export function aggregatePages(tool: Tool, headset: string, pages: readonly Page[]): Aggregate {
  const groups = new Map<string, ListedEntry[]>()
  const entries = pages.flatMap(listedEntriesOf)
  for (const listed of entries) {
    const key = cellKey(listed.entry.submission)
    const group = groups.get(key)
    if (group === undefined) groups.set(key, [listed])
    else group.push(listed)
  }
  const cells = Object.fromEntries(
    [...groups].sort(([first], [second]) => first.localeCompare(second)).map(([key, group]) => [key, cellOf(group)]),
  )
  return { version: aggregateVersion, tool, headset, count: entries.length, cells }
}

export const serialize = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`

/**
 * Pages and lookups grow with every submission and hold most of the published bytes, so their
 * records are written compactly, one per line, which keeps the site small and each change a
 * one-line diff. `frame` holds the other fields; `field` names the record set, written last.
 */
function serializeByLine(frame: Readonly<Record<string, unknown>>, field: string, records: Readonly<Record<string, unknown>>): string {
  const header = `${JSON.stringify(frame).slice(0, -1)},${JSON.stringify(field)}:`
  const lines = Object.entries(records).map(([key, record]) => `${JSON.stringify(key)}:${JSON.stringify(record)}`)
  return lines.length === 0 ? `${header}{}}\n` : `${header}{\n${lines.join(',\n')}\n}}\n`
}

export const serializePage = ({ version, tool, headset, page, entries }: Page): string =>
  serializeByLine({ version, tool, headset, page }, 'entries', entries)

export const serializeLookup = ({ version, lookup, issues }: IssueLookup): string =>
  serializeByLine({ version, lookup }, 'issues', issues)

export const serializeContributor = ({ version, author, measures }: ContributorMeasures): string =>
  serializeByLine({ version, author }, 'measures', measures)
