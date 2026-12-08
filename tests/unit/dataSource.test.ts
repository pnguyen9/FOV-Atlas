// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import type { DataSource } from '../../src/lib/siteData'
import { emptyIndex } from '../../src/lib/submissionStore'
import { useDataSource } from '../../src/state/dataSource'
import { publishedFilesKey } from '../../src/state/publishedFiles'
import { serveSite } from './serveSite'

const readerOf = (read: () => void) => ({
  setup: () => {
    read()
    return () => null
  },
})

describe('useDataSource', () => {
  it('reads the files the app root provides', async () => {
    const site = serveSite()
    let dataSource: DataSource | undefined
    const reader = readerOf(() => {
      dataSource = useDataSource()
    })
    mount(reader, { global: { provide: { [publishedFilesKey as symbol]: site.publishedFiles } } })
    expect(await dataSource?.loadIndex()).toEqual({ ok: true, value: emptyIndex() })
    expect(site.requested).toEqual(['data/index.json'])
  })

  it('throws when nothing provides the files', () => {
    expect(() => mount(readerOf(useDataSource))).toThrow('No published files were provided')
  })
})
