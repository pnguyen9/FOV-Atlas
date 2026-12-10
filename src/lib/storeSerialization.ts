/**
 * The text of the store's files: indented JSON ending in a newline, or one record per line for the
 * files that grow with every submission.
 */

import type { ContributorMeasures, IssueLookup, Page } from './storeSchema.ts'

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
