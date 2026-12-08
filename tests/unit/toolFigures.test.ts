import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { effectScope, ref, type EffectScope } from 'vue'
import { loadToolFigures, useKeyedLoad } from '../../src/pages/toolFigures'
import { loadIndex, loadedValue } from '../../src/lib/siteData'
import type { Tool } from '../../src/lib/submission'
import type { DataIndex } from '../../src/lib/submissionStore'
import { serveSite, type ServedSite } from './serveSite'
import { siteFiles } from './siteFixtures'

let site: ServedSite
let scopes: EffectScope[] = []

beforeEach(() => {
  site = serveSite(siteFiles())
})

afterEach(() => {
  for (const scope of scopes) scope.stop()
  scopes = []
  vi.unstubAllGlobals()
})

async function servedIndex(): Promise<DataIndex> {
  const dataIndex = loadedValue(await loadIndex())
  if (dataIndex === null) throw new Error('the index did not load')
  site.requested.length = 0
  return dataIndex
}

describe('loadToolFigures', () => {
  it('loads the aggregates of the tool and the rendered averages when asked', async () => {
    const loaded = await loadToolFigures({
      dataIndex: await servedIndex(),
      tool: 'vrhp',
      headsets: ['bigscreen-beyond-2', 'valve-index', 'htc-vive'],
      averages: true,
    })
    expect([...loaded.aggregates.keys()]).toEqual(['bigscreen-beyond-2', 'valve-index', 'htc-vive'])
    expect(loadedValue(loaded.aggregates.get('valve-index'))?.count).toBe(1)
    expect(loaded.aggregates.get('htc-vive')?.ok).toBe(false)
    expect([...loaded.averages.keys()]).toEqual(['bigscreen-beyond-2', 'valve-index', 'htc-vive'])
    expect(loadedValue(loaded.averages.get('bigscreen-beyond-2'))?.headset).toBe('bigscreen-beyond-2')
  })

  it('leaves the rendered averages out unless asked', async () => {
    const loaded = await loadToolFigures({ dataIndex: await servedIndex(), tool: 'wimfov', headsets: ['bigscreen-beyond-2'], averages: false })
    expect([...loaded.aggregates.keys()]).toEqual(['bigscreen-beyond-2'])
    expect(loaded.averages.size).toBe(0)
    expect(site.requested.filter((path) => path.startsWith('data/rendered/'))).toEqual([])
  })

  it('loads the rendered averages without a tool, and no aggregate', async () => {
    const loaded = await loadToolFigures({ dataIndex: await servedIndex(), tool: null, headsets: ['bigscreen-beyond-2'], averages: true })
    expect(loaded.aggregates.size).toBe(0)
    expect(loadedValue(loaded.averages.get('bigscreen-beyond-2'))?.headset).toBe('bigscreen-beyond-2')
    expect(site.requested).toEqual(['data/rendered/bigscreen-beyond-2.json'])
  })
})

describe('useKeyedLoad', () => {
  interface FiguresKey {
    readonly tool: Tool
    readonly headset: string
  }

  /** A load the test answers by hand, to choose the order the answers arrive in. */
  interface PendingLoad {
    readonly key: FiguresKey
    readonly answer: (value: string) => void
  }

  function startLoad(initial: FiguresKey | null) {
    const wanted = ref<FiguresKey | null>(initial)
    const pending: PendingLoad[] = []
    const wantedKeys: (FiguresKey | null)[] = []
    const answers: [string, FiguresKey][] = []
    const scope = effectScope()
    scopes.push(scope)
    scope.run(() => {
      useKeyedLoad({
        key: () => (wanted.value === null ? null : { ...wanted.value }),
        load: (key) =>
          new Promise<string>((resolve) => {
            pending.push({ key, answer: resolve })
          }),
        onWanted: (key) => wantedKeys.push(key),
        onLoaded: (answer, key) => {
          answers.push([answer, key])
        },
      })
    })
    const answerLoad = async (loadIndex: number, value: string): Promise<void> => {
      pending.at(loadIndex)?.answer(value)
      await flushPromises()
    }
    return { wanted, pending, wantedKeys, answers, scope, answerLoad }
  }

  it('loads nothing for a null key, telling the page it wants nothing', () => {
    const { pending, wantedKeys } = startLoad(null)
    expect(pending).toEqual([])
    expect(wantedKeys).toEqual([null])
  })

  it('passes the answer on with the key it was loaded for', async () => {
    const { pending, answers, answerLoad } = startLoad({ tool: 'vrhp', headset: 'valve-index' })
    expect(pending.map((load) => load.key)).toEqual([{ tool: 'vrhp', headset: 'valve-index' }])
    await answerLoad(0, 'index figures')
    expect(answers).toEqual([['index figures', { tool: 'vrhp', headset: 'valve-index' }]])
  })

  it('loads again when the headset changes and the tool stays, dropping the answer for the headset left', async () => {
    const { wanted, pending, wantedKeys, answers, answerLoad } = startLoad({ tool: 'vrhp', headset: 'valve-index' })
    wanted.value = { tool: 'vrhp', headset: 'bigscreen-beyond-2' }
    await flushPromises()
    expect(pending.map((load) => load.key.headset)).toEqual(['valve-index', 'bigscreen-beyond-2'])
    expect(wantedKeys.map((key) => key?.headset)).toEqual(['valve-index', 'bigscreen-beyond-2'])
    await answerLoad(1, 'beyond figures')
    await answerLoad(0, 'index figures')
    expect(answers).toEqual([['beyond figures', { tool: 'vrhp', headset: 'bigscreen-beyond-2' }]])
  })

  it('drops the answer for a tool left while it loads', async () => {
    const { wanted, answers, answerLoad } = startLoad({ tool: 'vrhp', headset: 'valve-index' })
    wanted.value = { tool: 'wimfov', headset: 'valve-index' }
    await flushPromises()
    await answerLoad(0, 'vrhp figures')
    expect(answers).toEqual([])
    await answerLoad(1, 'wimfov figures')
    expect(answers).toEqual([['wimfov figures', { tool: 'wimfov', headset: 'valve-index' }]])
  })

  it('drops the first answer when the page leaves a key and comes back to it while it loads', async () => {
    const { wanted, pending, answers, answerLoad } = startLoad({ tool: 'vrhp', headset: 'valve-index' })
    wanted.value = { tool: 'wimfov', headset: 'valve-index' }
    await flushPromises()
    wanted.value = { tool: 'vrhp', headset: 'valve-index' }
    await flushPromises()
    expect(pending).toHaveLength(3)
    await answerLoad(0, 'first')
    await answerLoad(1, 'left')
    expect(answers).toEqual([])
    await answerLoad(2, 'latest')
    expect(answers.map(([answer]) => answer)).toEqual(['latest'])
  })

  it('drops an answer once the key turns null', async () => {
    const { wanted, wantedKeys, answers, answerLoad } = startLoad({ tool: 'vrhp', headset: 'valve-index' })
    wanted.value = null
    await flushPromises()
    expect(wantedKeys.at(-1)).toBeNull()
    await answerLoad(0, 'index figures')
    expect(answers).toEqual([])
  })

  it('passes nothing on once its scope has ended while a load was pending', async () => {
    const { pending, answers, scope, answerLoad } = startLoad({ tool: 'vrhp', headset: 'valve-index' })
    expect(pending).toHaveLength(1)
    scope.stop()
    await answerLoad(0, 'index figures')
    expect(answers).toEqual([])
  })
})
